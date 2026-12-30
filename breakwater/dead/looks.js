// What the dead wear, by the seed the rules gave each. BLOCKOUT: colours of cloth only.
import * as T from 'three'
const cloth = [0x4b5146, 0x5a4d3d, 0x3e4a52, 0x6a5f4c, 0x46403c, 0x55603f], skin = [0x9aa79a, 0x8b9a92, 0xa3a08d]
export const lookOf = seed => ({ coat: new T.Color(cloth[seed % 6]), legs: new T.Color(cloth[(seed >> 3) % 6]).multiplyScalar(.7), skin: new T.Color(skin[(seed >> 5) % 3]) })
