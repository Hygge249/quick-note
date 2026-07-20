/**
 * 图标生成脚本 - 从 SVG 生成各尺寸 PNG
 * 运行: node generate-icons.js
 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svgPath = path.join(__dirname, 'icons', 'icon.svg');
const svgBuffer = fs.readFileSync(svgPath);

const sizes = [16, 48, 128];

async function generate() {
  for (const size of sizes) {
    const pngPath = path.join(__dirname, 'icons', `icon${size}.png`);
    await sharp(svgBuffer)
      .resize(size, size)
      .png()
      .toFile(pngPath);
    console.log(`✅ 已生成 icon${size}.png (${size}x${size})`);
  }
  console.log('\n所有图标生成完成！');
}

generate().catch(err => {
  console.error('❌ 图标生成失败:', err.message);
  process.exit(1);
});
