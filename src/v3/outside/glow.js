// Lifts a Lambert material's own colour into its emissive term, so dark vertex colours still read on the night street.
export function glow(mat, k) {
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); };
  mat.customProgramCacheKey = () => `glow${k}`;
  return mat;
}
