// Draws each frame. Right now it draws the scene directly. Task R3 adds
// post-processing here (bloom, vignette, film grain), which is why every frame
// goes through game.post.render() instead of calling the renderer directly.

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createPost(game) {
  game.post = {
    render() {
      game.renderer.toneMappingExposure = game.tuning.render.exposure;
      game.renderer.render(game.scene, game.camera);
    },
  };
  return { name: 'post' };
}
