import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import CFB from 'cfb'
import { AppError } from '../../../lib/errors.ts'

// Encryption of Office files, as described in [MS-OFFCRYPTO]. New files use the "agile" kind with AES-256 and SHA-512.
const SPINS = 100_000
/** Turns of the "standard" kind, which Word 2007 writes. */
const STANDARD_SPINS = 50_000
const SIZE_BYTES = 8
const SEGMENT = 4096
const BLOCK = 16
const KEY_BYTES = 32
const BLOCK_KEYS = {
  verifierInput: [0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79],
  verifierHash: [0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e],
  key: [0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6],
  hmacKey: [0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6],
  hmacValue: [0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33],
}

type Bytes = Uint8Array<ArrayBuffer>
type Hash = (data: Uint8Array) => Uint8Array

const HASHES: Record<string, Hash> = { SHA1: sha1, SHA256: sha256, SHA384: sha384, SHA512: sha512 }

const random = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length))
const fromBase64 = (text: string): Bytes => Uint8Array.from(atob(text), (letter) => letter.codePointAt(0)!)
const base64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, (byte) => String.fromCodePoint(byte)).join(''))

function join(...parts: ArrayLike<number>[]): Bytes {
  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0))
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

function number32(value: number): Bytes {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, true)
  return bytes
}

/** Cuts a digest to the length of a key, or fills what is missing. */
function fit(digest: Uint8Array, length: number): Bytes {
  const bytes = new Uint8Array(length).fill(0x36)
  bytes.set(digest.subarray(0, length))
  return bytes
}

const ivFrom = (salt: Bytes, blockKey: ArrayLike<number>, hash: Hash = sha512): Bytes => fit(hash(join(salt, blockKey)), BLOCK)

const importKey = (key: Bytes): Promise<CryptoKey> => crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt', 'decrypt'])

async function encrypt(key: CryptoKey, iv: Bytes, data: Uint8Array): Promise<Bytes> {
  const length = Math.ceil(data.length / BLOCK) * BLOCK
  const padded = new Uint8Array(length)
  padded.set(data)
  // The browser always adds one more block, which this format does not have.
  return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, padded)).subarray(0, length)
}

async function decrypt(key: CryptoKey, iv: Bytes, data: Uint8Array): Promise<Bytes> {
  // The browser wants an extra block at the end, so it is made here.
  const ending = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: join(data.subarray(-BLOCK)) }, key, new Uint8Array())
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, join(data, new Uint8Array(ending))))
}

/** Slow on purpose, so guessing the password takes too long. */
function stretch(password: string, salt: Bytes, hash: Hash = sha512, spins = SPINS): Uint8Array {
  const text = new Uint8Array(password.length * 2)
  const view = new DataView(text.buffer)
  for (let index = 0; index < password.length; index++) {
    const point = password.codePointAt(index)!
    // Emojis take two places, and this is the first of them.
    view.setUint16(index * 2, point > 0xffff ? 0xd800 + ((point - 0x10000) >> 10) : point, true)
  }
  let digest = hash(join(salt, text))
  const step = new Uint8Array(4 + digest.length)
  const counter = new DataView(step.buffer)
  for (let spin = 0; spin < spins; spin++) {
    counter.setUint32(0, spin, true)
    step.set(digest, 4)
    digest = hash(step)
  }
  return digest
}

/** Works on the content in pieces, each one with its own start value. */
async function inSegments(data: Uint8Array, salt: Bytes, hash: Hash, work: (iv: Bytes, segment: Uint8Array) => Promise<Bytes>): Promise<Bytes> {
  const count = Math.ceil(data.length / SEGMENT)
  return join(...(await Promise.all(Array.from({ length: count }, (_, index) => work(ivFrom(salt, number32(index), hash), data.subarray(index * SEGMENT, (index + 1) * SEGMENT))))))
}

const CIPHER = 'blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"'

/** Encrypts a DOCX file, so Word asks for the password to open it. */
export async function protectDocx(data: Uint8Array, password: string): Promise<Bytes> {
  const [dataSalt, passwordSalt] = [random(BLOCK), random(BLOCK)]
  const secret = random(KEY_BYTES)
  const secretKey = await importKey(secret)
  const encrypted = join(number32(data.length), number32(0), await inSegments(data, dataSalt, sha512, (iv, segment) => encrypt(secretKey, iv, segment)))

  const hmacKey = random(64)
  const signature = hmac(sha512, hmacKey, encrypted)
  const digest = stretch(password, passwordSalt)
  const seal = async (blockKey: number[], value: Uint8Array) => {
    const key = await importKey(fit(sha512(join(digest, blockKey)), KEY_BYTES))
    return base64(await encrypt(key, passwordSalt, value))
  }
  const sign = async (blockKey: number[], value: Uint8Array) => base64(await encrypt(secretKey, ivFrom(dataSalt, blockKey), value))
  const verifier = random(BLOCK)

  const info = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><keyData saltSize="16" ${CIPHER} saltValue="${base64(dataSalt)}"/><dataIntegrity encryptedHmacKey="${await sign(BLOCK_KEYS.hmacKey, hmacKey)}" encryptedHmacValue="${await sign(BLOCK_KEYS.hmacValue, signature)}"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${SPINS}" saltSize="16" ${CIPHER} saltValue="${base64(passwordSalt)}" encryptedVerifierHashInput="${await seal(BLOCK_KEYS.verifierInput, verifier)}" encryptedVerifierHashValue="${await seal(BLOCK_KEYS.verifierHash, sha512(verifier))}" encryptedKeyValue="${await seal(BLOCK_KEYS.key, secret)}"/></keyEncryptor></keyEncryptors></encryption>`

  const file = CFB.utils.cfb_new()
  // The library adds this mark of its own to every new file.
  CFB.utils.cfb_del(file, '\u0001Sh33tJ5')
  CFB.utils.cfb_add(file, 'EncryptionInfo', join([4, 0, 4, 0, 0x40, 0, 0, 0], new TextEncoder().encode(info)))
  CFB.utils.cfb_add(file, 'EncryptedPackage', encrypted)
  return join(CFB.write(file, { type: 'array' }) as number[])
}

const sameStart = (a: Uint8Array, b: Uint8Array): boolean => a.every((byte, index) => byte === b[index])

/** Opens a DOCX file that asks for a password. */
export async function unlockDocx(data: Uint8Array, password: string): Promise<Bytes> {
  const file = CFB.read(data, { type: 'array' })
  const info = CFB.find(file, 'EncryptionInfo')
  const content = CFB.find(file, 'EncryptedPackage')
  if (!info || !content) throw new AppError('unreadable')
  const [header, body] = [join(info.content), join(content.content)]
  const isAgile = header[0] === 4 && header[2] === 4
  const encrypted = body.subarray(SIZE_BYTES)
  const result = await (isAgile ? unlockAgile(new TextDecoder().decode(header), encrypted, password) : unlockStandard(header, encrypted, password))
  return result.slice(0, new DataView(body.buffer).getUint32(0, true))
}

async function unlockAgile(info: string, encrypted: Bytes, password: string): Promise<Bytes> {
  const tag = (name: string): string => new RegExp(String.raw`<(?:\w+:)?${name}\s[^>]*>`).exec(info)?.[0] ?? ''
  const attribute = (element: string, name: string): string => new RegExp(String.raw`\s${name}="([^"]*)"`).exec(element)?.[1] ?? ''
  const [contentTag, keyTag] = [tag('keyData'), tag('encryptedKey')]
  const [contentHash, keyHash] = [contentTag, keyTag].map((element) => HASHES[attribute(element, 'hashAlgorithm')])
  if (!contentHash || !keyHash) throw new AppError('unreadable')

  const salt = fromBase64(attribute(keyTag, 'saltValue'))
  const digest = stretch(password, salt, keyHash, Number(attribute(keyTag, 'spinCount')))
  const open = async (blockKey: number[], name: string) => {
    const key = await importKey(fit(keyHash(join(digest, blockKey)), Number(attribute(keyTag, 'keyBits')) / 8))
    return decrypt(key, fit(salt, BLOCK), fromBase64(attribute(keyTag, name)))
  }
  const verifier = await open(BLOCK_KEYS.verifierInput, 'encryptedVerifierHashInput')
  if (!sameStart(keyHash(verifier), await open(BLOCK_KEYS.verifierHash, 'encryptedVerifierHashValue'))) throw new AppError('password')

  const secret = await open(BLOCK_KEYS.key, 'encryptedKeyValue')
  const key = await importKey(secret.slice(0, Number(attribute(contentTag, 'keyBits')) / 8))
  return inSegments(encrypted, fromBase64(attribute(contentTag, 'saltValue')), contentHash, (iv, segment) => decrypt(key, iv, segment))
}

/** Decrypts blocks that do not depend on each other, a mode that browsers do not have. */
async function decryptBlocks(key: CryptoKey, data: Bytes): Promise<Bytes> {
  const result = await decrypt(key, new Uint8Array(BLOCK), data)
  // The browser mixes each block with the one before it. Mixing them again undoes it.
  for (let index = BLOCK; index < result.length; index++) result[index]! ^= data[index - BLOCK]!
  return result
}

async function unlockStandard(info: Bytes, encrypted: Bytes, password: string): Promise<Bytes> {
  const view = new DataView(info.buffer)
  const keyBytes = view.getUint32(28, true) / 8
  const verifierAt = 12 + view.getUint32(8, true)
  const field = (offset: number, length: number): Bytes => info.slice(verifierAt + offset, verifierAt + offset + length)

  const digest = sha1(join(stretch(password, field(4, 16), sha1, STANDARD_SPINS), number32(0)))
  const mix = (pad: number): Uint8Array => sha1(new Uint8Array(64).fill(pad).map((byte, index) => byte ^ (digest[index] ?? 0)))
  const key = await importKey(join(mix(0x36), mix(0x5c)).slice(0, keyBytes))
  const verifier = await decryptBlocks(key, field(20, 16))
  if (!sameStart(sha1(verifier), await decryptBlocks(key, field(40, 32)))) throw new AppError('password')
  return decryptBlocks(key, encrypted)
}
