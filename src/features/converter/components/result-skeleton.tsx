/** Keeps the shape of the result while the link is being looked up. */
export function ResultSkeleton({ wide }: Readonly<{ wide: boolean }>) {
  return (
    <div aria-hidden="true" className="appear flex flex-col items-center gap-5 pt-1 sm:flex-row sm:items-end sm:gap-7 sm:pt-4">
      <div className={`placeholder-block shrink-0 rounded-box ${wide ? 'aspect-video w-full max-w-sm sm:w-80 lg:w-96 short:w-56' : 'size-48 sm:size-56 short:size-32'}`} />
      <div className="flex w-full flex-col items-center gap-4 sm:items-start">
        <div className="placeholder-block h-5 w-20 rounded-full" />
        <div className="placeholder-block h-9 w-4/5 rounded-full" />
        <div className="placeholder-block h-5 w-2/5 rounded-full" />
      </div>
    </div>
  )
}
