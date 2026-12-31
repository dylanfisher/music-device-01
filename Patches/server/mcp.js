// The MCP server. It is a thin layer over the live Visor and starts it if it isn't running.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const BASE = `http://localhost:${process.env.VISOR_PORT || 4848}/api/`;
const post = (tool, args) => fetch(BASE + tool, { method: 'POST', body: JSON.stringify(args || {}) });
let starting = null;
const start = () => (starting ||= (async () => {
  spawn(process.execPath, [fileURLToPath(new URL('./device.js', import.meta.url)), '--idle'], { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 100)); try { if ((await post('status')).ok) return; } catch {} }
  throw new Error('The Visor did not start. Run "npm start" in the Patches folder to see why');
})().finally(() => (starting = null)));
async function call(tool, args) {
  let r; try { r = await post(tool, args); } catch { await start(); r = await post(tool, args); }
  const j = await r.json(); if (j.error) throw new Error(j.error); return j.result;
}
const text = v => ({ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) }), image = data => ({ type: 'image', data, mimeType: 'image/png' });
const tool = (name, title, description, inputSchema, run, readOnlyHint = false) => server.registerTool(name, { title, description, inputSchema, annotations: { readOnlyHint, openWorldHint: false } }, async a => { try { return { content: await run(a) }; } catch (e) { return { isError: true, content: [text(e.message)] }; } });

const pad = z.array(z.number().int()).length(2), pads = z.union([pad, z.array(pad).min(1)]), at01 = z.array(z.number().min(0).max(1)).length(2);
const command = z.object({
  tap: pads.optional().describe('Press and let go: [column, row], or a list of pads for a chord'), hold: z.number().optional().describe('With tap: seconds to hold, default 0.12'),
  press: pads.optional().describe('Press and keep holding'), release: z.union([pads, z.literal('all')]).optional().describe('Let go of held pads, or "all"'),
  slide: z.array(pad).min(2).optional().describe('Draw a finger through these pads'), stay: z.boolean().optional().describe('With slide: keep holding the last pad'),
  knob: z.number().int().optional().describe('Turn knob 1 to 8, together with "to" or "by"'), to: z.number().optional().describe('Knob position, 0 to 1'), by: z.number().optional().describe('Turn by this much, such as -0.1'),
  push: z.number().int().optional().describe('Push knob 1 to 8'), button: z.number().int().optional().describe('Press front button 1 to 4'),
  job: z.string().optional().describe('Do a button job directly: a, b, c, shift, patch, back, play, rec, clear, fresh, dice, fast or keep. With "assign": the job to give the button'), assign: z.number().int().optional().describe('Give front button 1 to 4 another job'),
  touch: z.union([at01, z.array(at01).min(1)]).optional().describe('Touch the picture on the wide screen: [x, y] from 0 to 1, or a list of points to draw through'),
  midi: z.object({ type: z.enum(['on', 'off', 'cc']), note: z.number().optional(), velocity: z.number().optional(), cc: z.number().optional(), value: z.number().optional(), channel: z.number().optional() }).optional(),
  keep: z.union([z.boolean(), z.string()]).optional().describe('Keep a patch playing behind the others: true for the one in front, or a patch id. With on: false it is let go'), on: z.boolean().optional().describe('With keep'),
  patch: z.string().optional().describe('Switch to this patch id'), play: z.boolean().optional().describe('Start or stop time'), bpm: z.number().optional(), double: z.boolean().optional(), shift: z.boolean().optional(),
});

const server = new McpServer({ name: 'visor', version: '1.0.0' }, { instructions: 'Plays and tests patches for the Visor synth: 16 columns by 8 rows of lit pads, 8 push knobs, a 1920 x 480 touch screen and 4 front buttons. Everything counts from 1, and [1, 1] is the back left pad. There is one live device, shared with the person\'s open page, so visor_do changes what they see and hear. To try things without disturbing them, or to get the same result every time, use visor_rehearse. Up to 3 patches can be kept on behind the one in front, and patches can react to each other. Patches are files in Patches/patches; saving one updates the live device if it passes its check. Read Patches/README.md before writing one.' });
tool('visor_status', 'Visor status', 'What the live device is doing: patch, knobs with their readouts and help, button jobs, held pads, and any faults in patch code.', {}, async () => [text(await call('status'))], true);
tool('visor_patches', 'List patches', 'Every patch with its id and what it does, and any patch files that failed to load.', {}, async () => [text(await call('patches'))], true);
tool('visor_do', 'Play the Visor', 'Plays the live device. Runs a list of commands in order, each an object with one action, such as {"patch":"tide"}, {"tap":[[3,4],[5,4]]}, {"knob":2,"to":0.7}, {"push":1}, {"button":3}. {"wait":8} lets 8 steps (sixteenth notes) pass. Returns the notes it caused and the new state.', { commands: z.array(command.extend({ wait: z.number().optional().describe('Let this many steps pass') })).min(1).max(100) }, async a => [text(await call('do', a))]);
tool('visor_look', 'Look at the Visor', 'A picture of the live device. "all" shows the screen, pads and button names flat, and always works. "model" is the 3D view and needs the page to be open.', { what: z.enum(['all', 'screen', 'pads', 'model']).default('all'), view: z.enum(['play', 'screens', 'top', 'side', 'back']).optional().describe('Camera for "model"') }, async a => { const r = await call('look', a); return [image(r.png), ...(r.pads ? [text(r.pads.join('\n'))] : [])]; }, true);
tool('visor_notes', 'Recent notes', 'The notes the live device played in the last few seconds.', { seconds: z.number().default(5), limit: z.number().int().default(200) }, async a => [text(await call('notes', a))], true);
tool('visor_rehearse', 'Rehearse a patch', 'Runs a patch, alone or with others kept on behind it, from the start on a private copy, faster than real time and without touching the live device. The same seed and script always give the same result. Returns notes, final pads, faults, pictures at chosen steps, and sound levels.', {
  patch: z.string(), with: z.array(z.string()).max(3).optional().describe('Patches to keep on behind it, so you can hear how they react to each other'), steps: z.number().int().min(1).max(1024).default(64).describe('Length in sixteenth notes'), seed: z.union([z.string(), z.number()]).default(1), bpm: z.number().min(40).max(240).default(104),
  knobs: z.record(z.string(), z.number()).optional().describe('Starting knob positions, such as {"1": 0.8}'), script: z.array(command.extend({ at: z.number().optional().describe('Step to do this on, default 0') })).max(200).optional(),
  pictures: z.array(z.number().int()).max(6).optional().describe('Steps to take a picture at'), sound: z.boolean().default(false).describe('Measure loudness, up to the first 60 seconds'), wav: z.boolean().default(false).describe('Also save a WAV file in Patches/renders'), maxNotes: z.number().int().max(1000).default(120),
}, async a => { const { shots, ...r } = await call('rehearse', a); return [text(r), ...shots.flatMap(s => [text(`Step ${s.step}`), image(s.png)])]; });
tool('visor_check', 'Check patches', 'Tries every control on a patch in a separate process and lists mistakes. Leave patch out to check them all.', { patch: z.string().optional() }, async a => [text(await call('check', a))], true);
tool('visor_sessions', 'Saved sessions', 'Saves or loads the knobs, patterns and button jobs of every patch under a name. Loading replaces what is on the live device.', { action: z.enum(['list', 'save', 'load']).default('list'), name: z.string().optional() }, async a => [text(await call('sessions', a))]);
tool('visor_hardware_mode', 'Real hardware mode', 'Shows the pads as the real wiring would: about 20 updates a second, with coarse faint colors.', { on: z.boolean() }, async a => [text(await call('hardware', a))]);
tool('visor_open', 'Open the 3D page', 'Opens the 3D page in the browser on this computer, unless it is already open.', {}, async () => [text(await call('open'))]);
await server.connect(new StdioServerTransport());
