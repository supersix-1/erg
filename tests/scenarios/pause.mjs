// Pausing stops game time; unpausing resumes it.
export async function run({ page, check, advance, snapshot }) {
  await advance(1);
  await page.keyboard.press('Escape');
  const paused = await snapshot();
  check(paused.paused === true, 'Esc pauses the game');
  await advance(1);
  const still = await snapshot();
  check(still.elapsed === paused.elapsed, 'game time does not advance while paused');
  await page.keyboard.press('Escape');
  await advance(1);
  const resumed = await snapshot();
  check(resumed.paused === false && resumed.elapsed > still.elapsed, 'Esc again resumes the game');
}
