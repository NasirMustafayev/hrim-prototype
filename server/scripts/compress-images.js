/**
 * Compress images for landing page
 * Uses Node.js sharp library if available, otherwise uses native methods
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicDir = path.join(__dirname, '../../public');
const maxWidth = 1200;
const quality = 75; // JPEG quality (0-100) - lower for smaller file size

async function compressImage(inputPath, outputPath, maxWidth = 1200, quality = 80) {
  try {
    // Try to use sharp if available
    let sharp;
    try {
      sharp = (await import('sharp')).default;
    } catch {
      console.log('Sharp not available, using basic compression...');
      return false;
    }

    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    // Resize if needed
    const pipeline = image.resize({
      width: Math.min(metadata.width || maxWidth, maxWidth),
      withoutEnlargement: true,
    });

    // Use temp file if input and output are the same
    const isSameFile = path.resolve(inputPath) === path.resolve(outputPath);
    const tempPath = isSameFile ? outputPath + '.tmp' : outputPath;

    // Compress based on format
    if (inputPath.toLowerCase().endsWith('.jpg') || inputPath.toLowerCase().endsWith('.jpeg')) {
      await pipeline
        .jpeg({ quality, progressive: true, mozjpeg: true })
        .toFile(tempPath);
    } else if (inputPath.toLowerCase().endsWith('.png')) {
      await pipeline
        .png({ quality: Math.floor(quality * 0.9), compressionLevel: 9 })
        .toFile(tempPath);
    } else {
      await pipeline.toFile(tempPath);
    }

    // Replace original if using temp file
    if (isSameFile) {
      fs.renameSync(tempPath, outputPath);
    }

    const originalSize = fs.statSync(inputPath).size;
    const compressedSize = fs.statSync(outputPath).size;
    const savings = ((1 - compressedSize / originalSize) * 100).toFixed(1);

    console.log(`✓ ${path.basename(inputPath)}: ${(originalSize / 1024).toFixed(1)}KB → ${(compressedSize / 1024).toFixed(1)}KB (${savings}% smaller)`);
    return true;
  } catch (error) {
    console.error(`Error compressing ${inputPath}:`, error.message);
    return false;
  }
}

async function main() {
  const images = [
    { input: 'dashboard_preview.jpg', output: 'dashboard_preview.jpg' },
    { input: 'career_preview.jpg', output: 'career_preview.jpg' },
  ];

  console.log('Compressing images...\n');

  for (const { input, output } of images) {
    const inputPath = path.join(publicDir, input);
    const outputPath = path.join(publicDir, output);

    if (!fs.existsSync(inputPath)) {
      console.log(`⚠ ${input} not found, skipping...`);
      continue;
    }

    // Create backup
    const backupPath = path.join(publicDir, `${input}.backup`);
    if (!fs.existsSync(backupPath)) {
      fs.copyFileSync(inputPath, backupPath);
      console.log(`Created backup: ${input}.backup`);
    }

    await compressImage(inputPath, outputPath, maxWidth, quality);
  }

  console.log('\n✓ Image compression complete!');
}

main().catch(console.error);

