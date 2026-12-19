import path from 'node:path'
import { chromium } from 'playwright'

async function takeScreenshot() {
  const name = process.argv[2] || 'dashboard'
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filepath = path.join(__dirname, '..', 'screenshots', `${name}-${timestamp}.png`)

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 30000 })
    // Wait for map tiles and data to load
    await page.waitForTimeout(3000)
    await page.screenshot({ path: filepath, fullPage: true })
    console.log(`Screenshot saved: ${filepath}`)
  } finally {
    await browser.close()
  }
}

takeScreenshot().catch((err) => {
  console.error('Screenshot failed:', err)
  process.exitCode = 1
})
