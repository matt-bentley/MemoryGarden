export async function measure(game) {
  if (game.onCover || game.uiOpen || game.activeMiniGame) throw new Error('Enter the garden in free play first');
  const { renderer, scene } = game;
  const camera = game.camera.clone();
  const gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const frame = () => new Promise(requestAnimationFrame);
  const { width, height } = renderer.domElement;
  const ratio = renderer.getPixelRatio();
  const { autoReset } = renderer.info;
  const results = [];
  const queries = [];
  const originalTick = Object.getOwnPropertyDescriptor(game, 'tick');
  let sample;
  await frame();
  try {
    renderer.info.autoReset = false;
    renderer.setDrawingBufferSize(390, 844, 2);
    camera.aspect = 390 / 844;
    camera.updateProjectionMatrix();
    game.tick = () => {
      renderer.info.reset();
      const query = sample && timer && gl.createQuery();
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      renderer.render(scene, camera);
      if (query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        queries.push([query, sample]);
      }
      if (sample) {
        sample.calls += renderer.info.render.calls;
        sample.triangles += renderer.info.render.triangles;
      }
    };
    for (const view of ['spawn', 'pond']) {
      if (view === 'pond') {
        camera.position.set(12, 2.8, -3);
        camera.lookAt(14, 0, -13);
      }
      for (let index = 0; index < 10; index++) await frame();
      sample = { view, calls: 0, triangles: 0, times: [] };
      results.push(sample);
      for (let index = 0; index < 40; index++) await frame();
      sample = null;
    }
  } finally {
    if (originalTick) Object.defineProperty(game, 'tick', originalTick);
    else delete game.tick;
    renderer.info.autoReset = autoReset;
    renderer.setDrawingBufferSize(width / ratio, height / ratio, ratio);
    game.clock.getDelta();
    for (let index = 0; index < 6; index++) await frame();
    const valid = timer && !gl.getParameter(timer.GPU_DISJOINT_EXT);
    for (const [query, row] of queries) {
      if (valid && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        row.times.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      }
      gl.deleteQuery(query);
    }
  }
  return results.map(({ view, calls, triangles, times }) => ({
    view, calls: calls / 40, triangles: triangles / 40,
    meanGpuMs: times.length ? times.reduce((total, time) => total + time, 0) / times.length : null,
    medianGpuMs: times.sort((left, right) => left - right)[Math.floor(times.length / 2)] ?? null,
  }));
}