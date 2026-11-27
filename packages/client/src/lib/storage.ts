/** Small per-device conveniences (name, last room). Never required for the app to work. */
function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable – ignore */
  }
}

export const savedName = () => read('bingo.name');
export const saveName = (name: string) => write('bingo.name', name.trim());
export const savedRoom = () => read('bingo.room');
export const saveRoom = (code: string) => write('bingo.room', code);
