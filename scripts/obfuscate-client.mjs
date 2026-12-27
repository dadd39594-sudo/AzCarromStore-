import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const targetFile = process.argv[2];

if (!targetFile) {
  console.error('Usage: node scripts/obfuscate-client.mjs <path-to-asset-app.js>');
  process.exit(1);
}

const resolved = path.resolve(targetFile);
if (!fs.existsSync(resolved)) {
  console.error('obfuscate-client: file not found: ' + resolved);
  process.exit(1);
}

const required = process.env.AZ_REQUIRE_OBFUSCATION === '1';
if (process.env.AZ_SKIP_OBFUSCATION === '1' && !required) {
  console.log('obfuscate-client: skipped (AZ_SKIP_OBFUSCATION=1)');
  process.exit(0);
}

let terserMod = null;
let jsObf = null;
try {
  terserMod = require('terser');
} catch (e) {
  terserMod = null;
}
try {
  jsObf = require('javascript-obfuscator');
} catch (e) {
  jsObf = null;
}

if (!terserMod && !jsObf) {
  const msg = 'obfuscate-client: terser and javascript-obfuscator are not installed. Install via: npm install --no-save terser javascript-obfuscator';
  if (required) {
    console.error(msg);
    process.exit(1);
  }
  console.warn(msg + ' (skipping for non-release build)');
  process.exit(0);
}

async function run() {
  const original = fs.readFileSync(resolved, 'utf8');
  const origBytes = Buffer.byteLength(original, 'utf8');
  let code = original;

  // Preserve leading ES module import statements intact so WebView module loader always succeeds.
  const importHeaderLines = [];
  const lines = code.split(/\r?\n/);
  let bodyStart = 0;
  let inImport = false;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const trimmed = ln.trim();
    if (!inImport) {
      if (trimmed === '' || trimmed.startsWith('//')) {
        importHeaderLines.push(ln);
        bodyStart = i + 1;
        continue;
      }
      if (trimmed.startsWith('import ')) {
        importHeaderLines.push(ln);
        bodyStart = i + 1;
        if (!trimmed.endsWith(';')) inImport = true;
        continue;
      }
      break;
    } else {
      importHeaderLines.push(ln);
      bodyStart = i + 1;
      if (trimmed.endsWith(';')) inImport = false;
    }
  }
  const importHeader = importHeaderLines.join('\n').trim();
  let body = lines.slice(bodyStart).join('\n');

  if (terserMod && typeof terserMod.minify === 'function') {
    const min = await terserMod.minify(body, {
      module: true,
      ecma: 2020,
      compress: {
        defaults: true,
        drop_debugger: true,
        dead_code: true,
        pure_funcs: ['console.log', 'console.debug', 'console.info'],
        passes: 2
      },
      mangle: {
        toplevel: false,
        keep_fnames: false
      },
      format: {
        comments: false
      }
    });
    if (min && typeof min.code === 'string' && min.code.length > 0) {
      body = min.code;
    }
  } else if (required) {
    throw new Error('terser is required when AZ_REQUIRE_OBFUSCATION=1');
  }

  if (jsObf && typeof jsObf.obfuscate === 'function') {
    const obfResult = jsObf.obfuscate(body, {
      compact: true,
      controlFlowFlattening: true,
      controlFlowFlatteningThreshold: 0.3,
      deadCodeInjection: false,
      debugProtection: false,
      disableConsoleOutput: false,
      identifierNamesGenerator: 'hexadecimal',
      log: false,
      numbersToExpressions: true,
      renameGlobals: false,
      renameProperties: false,
      selfDefending: false,
      simplify: true,
      splitStrings: true,
      splitStringsChunkLength: 10,
      stringArray: true,
      stringArrayCallsTransform: true,
      stringArrayCallsTransformThreshold: 0.75,
      stringArrayEncoding: ['base64', 'rc4'],
      stringArrayIndexShift: true,
      stringArrayRotate: true,
      stringArrayShuffle: true,
      stringArrayWrappersCount: 2,
      stringArrayWrappersChainedCalls: true,
      stringArrayWrappersType: 'function',
      stringArrayThreshold: 0.75,
      target: 'browser-no-eval',
      transformObjectKeys: false,
      unicodeEscapeSequence: false
    });
    body = obfResult.getObfuscatedCode();
  } else if (required) {
    throw new Error('javascript-obfuscator is required when AZ_REQUIRE_OBFUSCATION=1');
  }

  const finalCode = (importHeader ? importHeader + '\n' : '') + body + '\n';
  fs.writeFileSync(resolved, finalCode, 'utf8');
  const outBytes = Buffer.byteLength(finalCode, 'utf8');
  console.log(
    `obfuscate-client: protected ${path.basename(resolved)} (${origBytes} -> ${outBytes} bytes)`
  );
}

run().catch((err) => {
  console.error('obfuscate-client failed:', err && err.message ? err.message : err);
  process.exit(1);
});
