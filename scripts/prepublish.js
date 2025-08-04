#!/usr/bin/env node

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

console.log('🔍 开始发布前检查...');

// 检查必要文件是否存在
const requiredFiles = [
  'build/index.js',
  'build/services/NacosService.js',
  'README.md',
  'LICENSE',
  'package.json'
];

console.log('\n📁 检查必要文件...');
for (const file of requiredFiles) {
  if (existsSync(file)) {
    console.log(`✅ ${file}`);
  } else {
    console.error(`❌ ${file} 不存在`);
    process.exit(1);
  }
}

// 检查package.json配置
console.log('\n📦 检查package.json配置...');
try {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf-8'));
  
  const requiredFields = [
    'name', 'version', 'description', 'main', 'bin',
    'author', 'license', 'repository', 'keywords'
  ];
  
  for (const field of requiredFields) {
    if (packageJson[field]) {
      console.log(`✅ ${field}: ${JSON.stringify(packageJson[field])}`);
    } else {
      console.error(`❌ 缺少必要字段: ${field}`);
      process.exit(1);
    }
  }
  
  // 检查bin配置
  if (packageJson.bin && packageJson.bin['prompt-discovery']) {
    console.log('✅ bin配置正确');
  } else {
    console.error('❌ bin配置错误');
    process.exit(1);
  }
  
  // 检查engines配置
  if (packageJson.engines && packageJson.engines.node) {
    console.log(`✅ Node.js版本要求: ${packageJson.engines.node}`);
  } else {
    console.warn('⚠️  建议添加engines字段指定Node.js版本要求');
  }
  
} catch (error) {
  console.error('❌ 解析package.json失败:', error.message);
  process.exit(1);
}

// 检查构建文件是否可执行
console.log('\n🔧 检查构建文件...');
try {
  const buildFile = 'build/index.js';
  const content = readFileSync(buildFile, 'utf-8');
  
  if (content.startsWith('#!/usr/bin/env node')) {
    console.log('✅ 构建文件包含正确的shebang');
  } else {
    console.error('❌ 构建文件缺少shebang行');
    process.exit(1);
  }
  
  // 检查文件权限（在Unix系统上）
  if (process.platform !== 'win32') {
    const { execSync } = await import('child_process');
    try {
      execSync(`ls -la ${buildFile}`);
    } catch (error) {
      console.warn('⚠️  无法检查文件权限');
    }
  }
  
} catch (error) {
  console.error('❌ 检查构建文件失败:', error.message);
  process.exit(1);
}

console.log('\n🎉 所有检查通过！可以安全发布到npm。');
console.log('\n📋 发布命令:');
console.log('  npm login');
console.log('  npm publish');
console.log('\n📋 或者发布到测试仓库:');
console.log('  npm publish --dry-run'); 