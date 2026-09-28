export async function resolve(specifier, context, next) {
  if (specifier === 'obsidian') return { url: new URL('./obsidian.js', import.meta.url).href, shortCircuit: true };
  return next(specifier, context);
}
