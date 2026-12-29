// Fixed 30 Hz input lists for reproducing combat sequences. Each step is a
// real keyboard action. Plus holds a key, minus releases it, bare taps once.
const takes = {
  plunge:[
    [0,['+w','+Shift']], [23,['Space']], [33,['e']], [40,['-w','-Shift']],
    [46,['+d','2']], [53,['-d','+ArrowLeft']], [57,['-ArrowLeft','+f']],
    [64,['-f','+a']], [70,['x']], [77,['-a','q']], [82,['3']],
    [90,['+f','+z']], [100,['-z','-f','+d']], [112,['-d','e']]
  ],
  rebound:[
    [0,['+b']], [7,['-b']], [9,['x']], [15,['Space','+a']],
    [24,['e']], [32,['-a']], [41,['+f','+z']], [55,['-f','-z','+d']],
    [64,['-d','+w']], [77,['h']], [95,['-w','3']], [100,['+f','+ArrowDown']],
    [102,['-ArrowDown']], [110,['-f','e']]
  ],
  squall:[
    [0,['+f']], [7,['+z']], [18,['-z','-f','+t']], [25,['-t','+a']],
    [35,['-a','3']], [42,['+f','+w','+Shift']], [57,['-f','+c']],
    [68,['-c','-Shift','-w','q']], [76,['2','+ArrowRight']], [83,['-ArrowRight','+f']],
    [90,['-f','e']], [99,['+a','x']], [106,['-a','+ArrowLeft']], [111,['-ArrowLeft','+f']]
  ]
}
module.exports=takes
