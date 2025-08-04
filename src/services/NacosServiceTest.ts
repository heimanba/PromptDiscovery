import { NacosService, PromptConfig, Prompt } from './NacosService.js';
import * as fs from 'fs';
import * as path from 'path';
import { EventEmitter } from 'events';

// 模拟NacosConfigClient
class MockNacosConfigClient {
  private configData: string;
  private listeners: Map<string, (content: string) => void> = new Map();
  
  constructor(configData: string) {
    this.configData = configData;
  }
  
  async getConfig(dataId: string, group: string): Promise<string> {
    return this.configData;
  }
  
  subscribe(params: { dataId: string; group: string }, listener: (content: string) => void): void {
    const key = `${params.dataId}:${params.group}`;
    this.listeners.set(key, listener);
  }
  
  unSubscribe(params: { dataId: string; group: string }, listener: any): void {
    const key = `${params.dataId}:${params.group}`;
    this.listeners.delete(key);
  }
  
  // 用于测试配置变更
  triggerConfigChange(dataId: string, group: string, newContent: string): void {
    const key = `${dataId}:${group}`;
    const listener = this.listeners.get(key);
    if (listener) {
      listener(newContent);
    }
    this.configData = newContent;
  }
}

// 重写NacosService类以便于测试
class TestableNacosService extends NacosService {
  constructor(options: any, mockClient: any) {
    super(options);
    // @ts-ignore - 覆盖私有属性
    this.client = mockClient;
  }
  
  // 显式继承EventEmitter的方法
  on(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.on(event, listener);
  }
}

// 测试辅助函数
function createTestPromptConfig(): PromptConfig {
  return [
    {
      id: "test1",
      title: "测试提示词1",
      description: "这是一个测试提示词",
      content: "测试内容1",
      tags: ["测试", "示例"]
    },
    {
      id: "test2",
      title: "测试提示词2",
      description: "这是另一个测试提示词",
      content: "测试内容2",
      tags: ["测试", "高级"]
    }
  ];
}

// 测试用例
async function runTests() {
  console.log("开始运行NacosService测试...");
  
  const testCachePath = path.join(process.cwd(), '.cache');
  const testConfigId = 'test_config';
  const testGroup = 'TEST_GROUP';
  
  // 确保测试缓存目录存在
  if (!fs.existsSync(testCachePath)) {
    fs.mkdirSync(testCachePath, { recursive: true });
  }
  
  // 清理之前的测试缓存
  const cacheFilePath = path.join(testCachePath, `${testConfigId}.json`);
  if (fs.existsSync(cacheFilePath)) {
    fs.unlinkSync(cacheFilePath);
  }
  
  // 创建测试配置
  const testConfig = createTestPromptConfig();
  const mockClient = new MockNacosConfigClient(JSON.stringify(testConfig));
  
  // 创建NacosService实例
  const nacosService = new TestableNacosService({
    serverAddr: 'localhost:8848',
    group: testGroup,
    configId: testConfigId,
    cachePath: testCachePath,
    refreshInterval: 1000 // 设置较短的刷新间隔以便于测试
  }, mockClient);
  
  // 测试1: 初始化服务
  console.log("测试1: 初始化服务");
  let readyEventFired = false;
  nacosService.on('ready', () => {
    readyEventFired = true;
  });
  
  await nacosService.init();
  
  if (readyEventFired) {
    console.log("✅ 初始化成功，ready事件已触发");
  } else {
    console.error("❌ 初始化失败，ready事件未触发");
  }
  
  // 测试2: 获取所有提示词
  console.log("\n测试2: 获取所有提示词");
  const allPrompts = nacosService.getAllPrompts();
  
  if (allPrompts.length === 2 && allPrompts[0].id === "test1" && allPrompts[1].id === "test2") {
    console.log("✅ 成功获取所有提示词");
  } else {
    console.error("❌ 获取所有提示词失败", allPrompts);
  }
  
  // 测试3: 根据ID获取提示词
  console.log("\n测试3: 根据ID获取提示词");
  const promptById = nacosService.getPromptById("test1");
  
  if (promptById && promptById.id === "test1" && promptById.title === "测试提示词1") {
    console.log("✅ 成功根据ID获取提示词");
  } else {
    console.error("❌ 根据ID获取提示词失败", promptById);
  }
  
  // 测试4: 根据标签获取提示词
  console.log("\n测试4: 根据标签获取提示词");
  const promptsByTag = nacosService.getPromptsByTags(["高级"]);
  
  if (promptsByTag.length === 1 && promptsByTag[0].id === "test2") {
    console.log("✅ 成功根据标签获取提示词");
  } else {
    console.error("❌ 根据标签获取提示词失败", promptsByTag);
  }
  
  // 测试5: 搜索提示词
  console.log("\n测试5: 搜索提示词");
  const searchResults = nacosService.searchPrompts("另一个");
  
  if (searchResults.length === 1 && searchResults[0].id === "test2") {
    console.log("✅ 成功搜索提示词");
  } else {
    console.error("❌ 搜索提示词失败", searchResults);
  }
  
  // 测试6: 配置变更事件
  console.log("\n测试6: 配置变更事件");
  let configChangedEventFired = false;
  nacosService.on('configChanged', (newConfig) => {
    configChangedEventFired = true;
    
    if (newConfig.length === 1 && newConfig[0].id === "updated") {
      console.log("✅ 配置变更事件包含正确的新配置");
    } else {
      console.error("❌ 配置变更事件包含错误的配置", newConfig);
    }
  });
  
  const updatedConfig: PromptConfig = [
    {
      id: "updated",
      title: "更新后的提示词",
      description: "这是更新后的提示词",
      content: "更新后的内容",
      tags: ["更新", "测试"]
    }
  ];
  
  // 模拟配置变更
  (mockClient as MockNacosConfigClient).triggerConfigChange(
    testConfigId,
    testGroup,
    JSON.stringify(updatedConfig)
  );
  
  // 等待事件触发
  await new Promise(resolve => setTimeout(resolve, 100));
  
  if (configChangedEventFired) {
    console.log("✅ 配置变更事件已触发");
  } else {
    console.error("❌ 配置变更事件未触发");
  }
  
  // 测试7: 从缓存加载
  console.log("\n测试7: 从缓存加载");
  
  // 创建一个新的服务实例，模拟连接失败以触发从缓存加载
  const failingMockClient = {
    getConfig: async () => { throw new Error('模拟连接失败'); },
    subscribe: () => {},
    unSubscribe: () => {}
  };
  
  const nacosServiceWithCache = new TestableNacosService({
    serverAddr: 'localhost:8848',
    group: testGroup,
    configId: testConfigId,
    cachePath: testCachePath,
    refreshInterval: 1000
  }, failingMockClient);
  
  let usingCacheEventFired = false;
  nacosServiceWithCache.on('usingCache', (cachedConfig) => {
    usingCacheEventFired = true;
    
    if (cachedConfig.length === 1 && cachedConfig[0].id === "updated") {
      console.log("✅ 从缓存加载的配置正确");
    } else {
      console.error("❌ 从缓存加载的配置错误", cachedConfig);
    }
  });
  
  let errorEventFired = false;
  nacosServiceWithCache.on('error', () => {
    errorEventFired = true;
  });
  
  await nacosServiceWithCache.init();
  
  if (usingCacheEventFired) {
    console.log("✅ 成功从缓存加载配置");
  } else {
    console.error("❌ 从缓存加载配置失败");
  }
  
  if (errorEventFired) {
    console.log("✅ 连接失败时正确触发了错误事件");
  } else {
    console.error("❌ 连接失败时未触发错误事件");
  }
  
  // 测试8: 关闭服务
  console.log("\n测试8: 关闭服务");
  await nacosService.close();
  await nacosServiceWithCache.close();
  console.log("✅ 服务已关闭");
  
  console.log("\n所有测试完成！");
  
  // 确保程序正常退出，不会因为刷新计时器而继续运行
  process.exit(0);
}

// 运行测试
runTests().catch(error => {
  console.error("测试过程中发生错误:", error);
  process.exit(1);
});