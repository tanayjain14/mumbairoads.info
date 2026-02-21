import { chromium } from 'playwright'
import path from 'path'
import fs from 'fs'

const SCREENSHOTS_DIR = path.join(__dirname, '..', 'screenshots')

async function takeScreenshot(name?: string) {
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = name ? `${name}-${timestamp}.png` : `dashboard-${timestamp}.png`
  const filepath = path.join(SCREENSHOTS_DIR, filename)

  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })

  try {
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 30000 })
    // Wait for map tiles and data to load
    await page.waitForTimeout(3000)
    await page.screenshot({ path: filepath, fullPage: true })
    console.log(`Screenshot saved: ${filepath}`)
  } catch (err) {
    console.error('Screenshot failed:', err)
  } finally {
    await browser.close()
  }

  return filepath
}

const name = process.argv[2]
takeScreenshot(name)
