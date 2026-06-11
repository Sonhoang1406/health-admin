import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';

const rootDir = process.cwd();
const port = Number(process.env.PORT || 5500);
const host = process.env.HOST || '127.0.0.1';
const prescriptionAiProxyTarget = 'https://son.ndwcdy.me/api/v1/openai/chat/';
const chatBotProxyBase = (process.env.CHAT_BOT_PROXY_BASE || 'https://son.ndwcdy.me/api/v1/chatbot').replace(/\/$/, '');

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function resolvePath(requestPath) {
  const normalizedPath = requestPath === '/' ? '/index.html' : requestPath;
  const safePath = path.normalize(normalizedPath).replace(/^(\.\.[/\\])+/, '');
  return path.join(rootDir, safePath);
}

async function readRequestBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function handlePrescriptionAiProxy(request, response) {
  if (request.method !== 'POST') {
    response.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ message: 'Method not allowed' }));
    return;
  }

  try {
    const bodyBuffer = await readRequestBody(request);
    const upstreamResponse = await fetch(prescriptionAiProxyTarget, {
      method: 'POST',
      headers: {
        'Content-Type': request.headers['content-type'] || 'application/json'
      },
      body: bodyBuffer
    });

    const responseBody = Buffer.from(await upstreamResponse.arrayBuffer());
    response.writeHead(upstreamResponse.status, {
      'Content-Type': upstreamResponse.headers.get('content-type') || 'application/json; charset=utf-8'
    });

    if (!responseBody.length) {
      response.end(JSON.stringify({
        message: upstreamResponse.ok
          ? 'Prescription AI returned an empty response body.'
          : 'Prescription AI request failed with an empty response body.'
      }));
      return;
    }

    response.end(responseBody);
  } catch (error) {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({
      message: 'Prescription AI proxy request failed.',
      detail: error instanceof Error ? error.message : 'Unknown proxy error'
    }));
  }
}

async function proxyRequest(request, response, targetUrl) {
  try {
    const bodyBuffer = ['POST', 'PUT', 'PATCH'].includes(request.method || '')
      ? await readRequestBody(request)
      : undefined;

    const upstreamResponse = await fetch(targetUrl, {
      method: request.method,
      headers: {
        'Content-Type': request.headers['content-type'] || 'application/json'
      },
      body: bodyBuffer
    });

    const responseBody = Buffer.from(await upstreamResponse.arrayBuffer());
    response.writeHead(upstreamResponse.status, {
      'Content-Type': upstreamResponse.headers.get('content-type') || 'application/json; charset=utf-8'
    });
    response.end(responseBody);
  } catch (error) {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({
      message: 'Chat bot proxy request failed.',
      detail: error instanceof Error ? error.message : 'Unknown proxy error'
    }));
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const parsedUrl = new url.URL(request.url, `http://${request.headers.host}`);

    if (parsedUrl.pathname === '/proxy/openai/chat/') {
      await handlePrescriptionAiProxy(request, response);
      return;
    }

    if (parsedUrl.pathname === '/proxy/health-ai/chat-bot/') {
      await proxyRequest(request, response, `${chatBotProxyBase}/chat`);
      return;
    }

    if (parsedUrl.pathname === '/proxy/health-ai/chat-bot/health') {
      await proxyRequest(request, response, `${chatBotProxyBase}/health`);
      return;
    }

    const filePath = resolvePath(parsedUrl.pathname);
    const fileData = await fs.readFile(filePath);
    const fileExtension = path.extname(filePath).toLowerCase();

    response.writeHead(200, {
      'Content-Type': mimeTypes[fileExtension] || 'application/octet-stream'
    });
    response.end(fileData);
  } catch (error) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});

server.listen(port, host, () => {
  console.log(`Static server running at http://${host}:${port}`);
});
