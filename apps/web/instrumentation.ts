/** On a permanent server the platform looks after itself: news every 15 minutes and a daily clean-up. Netlify has its own schedule. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.MEDIA_STORAGE !== 'netlify') {
    const { startAutopilot } = await import('@nexusfera/modules/autopilot/autopilot');
    startAutopilot();
  }
}
