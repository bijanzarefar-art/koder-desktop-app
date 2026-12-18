import { ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { TerminalManager } from '../terminal/terminal-manager';

const Size = { cols: z.number().int().min(1).max(1000), rows: z.number().int().min(1).max(1000) };
const OpenSchema = z.object({ workspaceId: z.string().min(1).nullable(), ...Size });
const WriteSchema = z.object({ id: z.string().min(1), data: z.string().max(100_000) });
const ResizeSchema = z.object({ id: z.string().min(1), ...Size });

export function registerTerminalIpcHandlers(terminals: TerminalManager): void {
  ipcMain.handle(IPC_CHANNELS.TERMINAL_OPEN, (_ev, raw: unknown) => terminals.start(OpenSchema.parse(raw)));
  ipcMain.handle(IPC_CHANNELS.TERMINAL_WRITE, (_ev, raw: unknown) => {
    const p = WriteSchema.parse(raw);
    terminals.write(p.id, p.data);
  });
  ipcMain.handle(IPC_CHANNELS.TERMINAL_RESIZE, (_ev, raw: unknown) => {
    const p = ResizeSchema.parse(raw);
    terminals.resize(p.id, p.cols, p.rows);
  });
  ipcMain.handle(IPC_CHANNELS.TERMINAL_CLOSE, (_ev, raw: unknown) => terminals.close(z.string().min(1).parse(raw)));
}
