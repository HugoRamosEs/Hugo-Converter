/** Keeps the shape of the result while the link is being looked up. */
export function ResultSkeleton({ wide, status }: Readonly<{ wide: boolean; status?: string }>) {
  return (
    <div className="workspace [--above:var(--band)]">
      <div className="workspace-main appear flex flex-col gap-5 p-4 sm:gap-7 sm:p-8 lg:px-9">
        <div className={`placeholder-block w-full rounded-lg ${wide ? 'aspect-video max-w-[min(48rem,92dvh)]' : 'aspect-square max-w-64 sm:max-w-80'}`} />
        <div className="placeholder-block h-8 w-4/5 max-w-xl rounded-md" />
        <output className="font-medium empty:hidden">{status}</output>
      </div>
      <div className="workspace-side max-lg:hidden" />
    </div>
  )
}
