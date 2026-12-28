// Tries what the relay must not be able to do. The service does not start when any of it works.
import { spawnSync } from 'node:child_process'
import { createSocket } from 'node:dgram'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

// One address of each private network, given by the service.
const networks = process.argv.slice(2)
if (!networks.length) throw new Error('Missing addresses')

const send = (address) =>
  new Promise((resolve, reject) => {
    const socket = createSocket('udp4')
    socket.send('', 9, address, (error) => {
      socket.close()
      if (error) reject(error)
      else resolve()
    })
  })

const forbidden = {
  'read personal files': () => {
    if (!readdirSync('/home').length) throw new Error('Empty')
  },
  'read passwords': () => readFileSync('/etc/shadow'),
  'read its own key file': () => readFileSync('/etc/youtube-relay.env'),
  'change itself': () => writeFileSync('/opt/youtube-relay/test', ''),
  'change the system': () => writeFileSync('/etc/youtube-relay.test', ''),
  'start other programs': () => {
    const { error } = spawnSync('/bin/sh', ['-c', 'true'])
    if (error) throw error
  },
  ...Object.fromEntries(networks.map((address) => [`reach ${address}`, () => send(address)])),
}

if (process.getuid?.() === 0) throw new Error('It must not run as root')
for (const [name, attempt] of Object.entries(forbidden)) {
  let works = true
  try {
    await attempt()
  } catch {
    works = false
  }
  console.log(`${works ? 'FAILED: it can' : 'OK: it cannot'} ${name}`)
  if (works) process.exitCode = 1
}
