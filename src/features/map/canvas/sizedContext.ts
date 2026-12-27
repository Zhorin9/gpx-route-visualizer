// A cleared context: sizing a canvas clears it, reset() does the same without reallocating it.
export function sizedContext(canvas: HTMLCanvasElement | null, width: number, height: number): CanvasRenderingContext2D | null {
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return null
  if (canvas.width !== width || canvas.height !== height || typeof ctx.reset !== 'function') {
    canvas.width = width
    canvas.height = height
  } else {
    ctx.reset()
  }
  return ctx
}
