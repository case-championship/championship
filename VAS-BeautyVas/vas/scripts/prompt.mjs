import { emitKeypressEvents } from 'node:readline';
export async function secret(label) {
  const input = process.stdin;
  if (!input.isTTY) throw Error('Для скрытого ввода откройте командную строку.');
  process.stdout.write(label);
  return new Promise((resolve) => {
    let value = '';
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    function keypress(ch, key) {
      if (key?.name === 'return' || key?.name === 'enter' || (key?.ctrl && key.name === 'c')) {
        input.removeListener('keypress', keypress);
        input.setRawMode(false);
        input.pause();
        process.stdout.write('\n');
        resolve(key.ctrl ? '' : value);
      } else if (key?.name === 'backspace') value = Array.from(value).slice(0, -1).join('');
      else if (ch && !key?.ctrl && !key?.meta && ch >= ' ') value += ch;
    }
    input.on('keypress', keypress);
  });
}
