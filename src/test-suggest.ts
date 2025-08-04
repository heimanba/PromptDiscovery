import { NacosService } from './services/NacosService.js';
import * as path from 'path';
import * as fs from 'fs';

// 创建一个简单的测试函数
async function testSuggestPrompts() {
  console.log('开始测试提示词推荐功能...');
  
  // 创建本地测试目录
  const cachePath = path.join(process.cwd(), '.cache');
  if (!fs.existsSync(cachePath)) {
    fs.mkdirSync(cachePath, { recursive: true });
  }
  
  // 初始化NacosService，使用本地测试配置
  const nacosService = new NacosService({
    serverAddr: '127.0.0.1:8848', // 这个地址可能无法连接，将使用本地缓存
    username: 'nacos',
    password: 'nacos',
    group: 'TEST_GROUP',
    configId: 'test_config',
    cachePath: cachePath
  });
  
  // 监听事件
  nacosService.on('error', (error) => {
    console.log('预期的错误事件:', error.message);
  });
  
  nacosService.on('usingCache', (config) => {
    console.log(`使用本地缓存，加载了 ${config.length} 个提示词`);
  });
  
  // 初始化服务
  await nacosService.init();
  
  // 测试场景
  const testCases = [
    {
      name: '测试场景1: 性能优化相关',
      context: 'function slowFunction() { // 这个函数性能很差，需要优化 }'
    },
    {
      name: '测试场景2: 单元测试相关',
      context: 'describe("测试套件", () => { it("should test something", () => {}) })'
    },
    {
      name: '测试场景3: API文档相关',
      context: '/** @api {get} /users 获取所有用户 */'
    },
    {
      name: '测试场景4: 无相关提示词',
      context: '这是一段与提示词库无关的文本'
    }
  ];
  
  // 模拟suggestPrompts工具的实现
  async function suggestPrompts(context: string, limit = 5) {
    // 提取关键词
    const contextWords = new Set<string>();
    
    // 按空格分词
    context.toLowerCase().split(/\s+/).forEach(word => {
      if (word.length > 2) contextWords.add(word);
    });
    
    // 按常见编程符号分词
    context.toLowerCase().split(/[\.,\(\)\{\}\[\]\:\;\-\_\=\+\/\*]/)
      .forEach(word => {
        word = word.trim();
        if (word.length > 2) contextWords.add(word);
      });
    
    // 提取驼峰命名法单词
    const camelCaseWords = context.match(/[a-z]+(?=[A-Z])|[A-Z][a-z]+/g) || [];
    camelCaseWords.forEach(word => {
      if (word.length > 2) contextWords.add(word.toLowerCase());
    });
    
    console.log('提取的关键词:', Array.from(contextWords));
    
    const allPrompts = nacosService.getAllPrompts();
    
    // 为每个提示词计算相关性分数
    const scoredPrompts = allPrompts.map(prompt => {
      let score = 0;
      const keywordMatches: string[] = [];
      
      // 标签匹配
      for (const tag of prompt.tags) {
        const tagLower = tag.toLowerCase();
        for (const word of contextWords) {
          if (tagLower.includes(word) || word.includes(tagLower)) {
            score += 3;
            keywordMatches.push(tag);
            break;
          }
        }
      }
      
      // 标题和描述匹配
      const titleLower = prompt.title.toLowerCase();
      const descLower = prompt.description.toLowerCase();
      for (const word of contextWords) {
        if (titleLower.includes(word)) {
          score += 2;
          keywordMatches.push(word);
        }
        if (descLower.includes(word)) {
          score += 1;
          if (!keywordMatches.includes(word)) {
            keywordMatches.push(word);
          }
        }
      }
      
      return { prompt, score, keywordMatches };
    });
    
    // 按分数排序并限制结果数量
    const sortedPrompts = scoredPrompts
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score);
    
    // 转换为结果格式
    const results = sortedPrompts.slice(0, limit).map(item => {
      return {
        ...item.prompt,
        matchScore: item.score,
        matchReasons: item.keywordMatches
      };
    });
    
    return {
      prompts: results,
      totalMatches: sortedPrompts.length
    };
  }
  
  // 运行测试
  for (const testCase of testCases) {
    console.log(`\n执行${testCase.name}`);
    console.log(`上下文: "${testCase.context}"`);
    
    const result = await suggestPrompts(testCase.context);
    
    if (result.totalMatches > 0) {
      console.log(`找到 ${result.totalMatches} 个相关提示词，前 ${result.prompts.length} 个为:`);
      result.prompts.forEach((prompt, index) => {
        console.log(`${index + 1}. ${prompt.title} (分数: ${prompt.matchScore})`);
        console.log(`   匹配原因: ${prompt.matchReasons.join(', ')}`);
      });
      
      // 记录使用统计
      if (result.prompts.length > 0) {
        const updatedPrompt = nacosService.trackPromptUsage(result.prompts[0].id);
        console.log(`已记录使用统计: ${updatedPrompt?.title}, 使用次数: ${updatedPrompt?.usageCount}`);
      }
    } else {
      console.log('没有找到相关提示词');
    }
  }
  
  // 显示所有提示词的使用统计
  console.log('\n提示词使用统计:');
  const allPrompts = nacosService.getAllPrompts();
  allPrompts.forEach(prompt => {
    console.log(`${prompt.title}: ${prompt.usageCount || 0} 次使用`);
  });
  
  // 关闭服务
  await nacosService.close();
  console.log('\n测试完成');
}

// 运行测试
testSuggestPrompts().catch(error => {
  console.error('测试失败:', error);
  process.exit(1);
});