import { execFile } from 'node:child_process';
import pc from 'picocolors';
import { createApp } from '../../server/index.js';
import { fail } from '../format.js';

export interface UiCommandOptions {
  port?: string;
  host?: string;
  open?: boolean;
}

function openBrowser(url: string): void {
  if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else if (process.platform === 'win32') {
    execFile('cmd', ['/c', 'start', '', url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

export async function runUiCommand(options: UiCommandOptions): Promise<void> {
  const port = Number(options.port || process.env.PORT || 3847);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    fail(`Invalid port: ${options.port}`);
  }
  const host = options.host || '127.0.0.1';
  const app = createApp({ serveWeb: true, port });

  const server = app.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log('');
    console.log(`  ${pc.bold('✳ Skill Atlas')} ${pc.dim('— Local Agent Skill Manager')}`);
    console.log(`  ${pc.cyan('Local UI:')}  ${pc.underline(url)}`);
    console.log(`  ${pc.dim('Press Ctrl+C to stop')}`);
    console.log('');

    if (options.open !== false) {
      openBrowser(url);
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      fail(
        `Port ${port} is already in use. Try running with another port, e.g.: skill-atlas ui --port ${port + 1}`
      );
    }
    fail(err.message);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
