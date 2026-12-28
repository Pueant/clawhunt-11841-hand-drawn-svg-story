// Storyboard for the 春山茶事 solar-term narrative: 3 scenes × 4 beats = 12 beats.
// `start` / `dur` are in scene-local scroll progress (0..1); beats occupy [0, STORY_END), the rest is a hold.
// Plain ES module so the Node test runner can import it without a build.

export const STORY_END = 0.86;
export const BEATS_PER_SCENE = 4;

export const SCENES = [
  {
    id: 'lichun',
    name: '立春 · 山峦茶园',
    file: 'scene_lichun.svg',
    accent: '#7FB069',
    summary: '太阳升到山脊上方，云从谷里漫上来；远山由淡到浓，梯田一层层铺开，茶寮落在半坡；新茶抽芽，两只鸟掠过。',
    product: '春山茶事 · 明前绿茶，3 月 20 日上市',
    beats: [
      { beat: 1, title: '日出', start: 0, dur: 0.215, caption: '立春。太阳先到，云从谷里漫上来。' },
      { beat: 2, title: '远山', start: 0.215, dur: 0.215, caption: '远山醒来，三层山脊由淡到浓。' },
      { beat: 3, title: '梯田', start: 0.43, dur: 0.215, caption: '梯田一层层铺开，茶寮落在半坡。' },
      { beat: 4, title: '新芽', start: 0.645, dur: 0.215, caption: '新茶抽芽，两只鸟掠过——春山的第一批茶，就在这一枝上。' },
    ],
  },
  {
    id: 'guyu',
    name: '谷雨 · 屋檐听雨',
    file: 'scene_guyu.svg',
    accent: '#5B8DB8',
    summary: '雨丝落在屋檐上，远山朦胧；竹叶与灯笼立在檐下；桌上一杯茶冒着热气，水盆里涟漪一圈圈散开。',
    product: '春山茶事 · 谷雨乌龙，4 月 20 日上市',
    beats: [
      { beat: 5, title: '落雨', start: 0, dur: 0.215, caption: '谷雨。雨落屋檐，远山退成一道淡影。' },
      { beat: 6, title: '檐下', start: 0.215, dur: 0.215, caption: '檐下有竹，竹叶被雨压低；灯笼亮着。' },
      { beat: 7, title: '一杯茶', start: 0.43, dur: 0.215, caption: '一杯茶放在桌上，热气慢慢升起来。' },
      { beat: 8, title: '涟漪', start: 0.645, dur: 0.215, caption: '檐水滴进盆里，涟漪一圈一圈散开。' },
    ],
  },
  {
    id: 'lixia',
    name: '立夏 · 溪桥荷风',
    file: 'scene_lixia.svg',
    accent: '#E07A5F',
    summary: '晴空与远山，蜻蜓掠过；一座石拱桥横跨溪水；荷叶田田、荷花初开、芦苇轻摇。',
    product: '春山茶事 · 立夏冷泡，5 月 5 日上市',
    beats: [
      { beat: 9, title: '初晴', start: 0, dur: 0.215, caption: '立夏。天放晴，蜻蜓先飞过溪面。' },
      { beat: 10, title: '石桥', start: 0.215, dur: 0.215, caption: '石拱桥把两岸连起来，桥石一块块显出来。' },
      { beat: 11, title: '溪水', start: 0.43, dur: 0.215, caption: '溪水从桥下过，五道水纹往后流。' },
      { beat: 12, title: '荷风', start: 0.645, dur: 0.215, caption: '荷叶田田，荷花初开，芦苇轻摇——夏天从这一朵开始。' },
    ],
  },
];
