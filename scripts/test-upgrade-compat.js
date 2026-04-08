#!/usr/bin/env node
/**
 * Test plugin compatibility with new OpenClaw version.
 * Simulates the plugin register(api) call with a mock API.
 */

const plugins = [
  { name: 'openclaw-message-bus', path: process.env.HOME + '/.openclaw/extensions/openclaw-message-bus' },
  { name: 'openclaw-memory', path: process.env.HOME + '/.openclaw/extensions/openclaw-memory' },
];

// Mock API that simulates what OpenClaw passes to plugin.register()
function createMockApi(pluginName) {
  const registeredTools = [];
  return {
    runtime: {
      logging: {
        getChildLogger: (name) => ({
          info: (...args) => {},
          warn: (...args) => {},
          error: (...args) => {},
        })
      },
      state: {
        resolveStateDir: () => '/tmp/openclaw-upgrade-test'
      }
    },
    // Simulate BOTH old behavior (full config) and new behavior (plugin config only)
    config: {
      plugins: {
        entries: {
          'openclaw-message-bus': {
            enabled: true,
            config: {
              agents: ['main', 'ops', 'creator'],
              notify: { enabled: false, replyChannel: 'feishu', replyTo: 'chat:test' }
            }
          },
          'openclaw-memory': { enabled: true, config: {} }
        }
      }
    },
    registerTool: (factory, opts) => {
      registeredTools.push(opts?.name || 'unknown');
    },
    registeredTools,
    on: () => {},
    registerChannel: () => {},
    registerCli: () => {},
  };
}

async function testPlugin(plugin) {
  console.log(`\n=== Testing: ${plugin.name} ===`);
  try {
    const mod = await import(plugin.path + '/index.js');
    const pluginObj = mod.default;
    
    console.log(`  id: ${pluginObj.id}`);
    console.log(`  name: ${pluginObj.name}`);
    
    const api = createMockApi(plugin.name);
    pluginObj.register(api);
    
    console.log(`  registered tools: ${api.registeredTools.join(', ')}`);
    console.log(`  ✅ PASS — plugin loaded and registered successfully`);
    return true;
  } catch (err) {
    console.log(`  ❌ FAIL — ${err.message}`);
    console.log(`  stack: ${err.stack?.split('\n').slice(0, 3).join('\n')}`);
    return false;
  }
}

async function main() {
  console.log('Plugin Upgrade Compatibility Test');
  console.log('=================================');
  
  let passed = 0;
  let failed = 0;
  
  for (const plugin of plugins) {
    const ok = await testPlugin(plugin);
    if (ok) passed++; else failed++;
  }
  
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
