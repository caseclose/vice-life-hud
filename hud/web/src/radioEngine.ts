/**
 * VICE FM Audio Engine — Pure Web Standard APIs (zero external dependencies).
 * - 98 live-verified HD FM stations (40 North America + 30 Europe + 14 Asia-Pacific + 14 Vice Neon)
 * - 4 offline procedural Web Audio ambient channels + independent Rain Overlay
 * - Retro GTA FM tuning static SFX
 * - Honest external music link parser (NetEase / QQ Music VIP / Spotify / Apple Music / Direct Stream)
 * - Native MediaSession lock-screen controls
 */

export type FmRegion = 'na' | 'eu' | 'asia' | 'vice';

export interface FmStation {
  id: string;
  freq: string;
  name: string;
  city: string;
  region: FmRegion;
  zh: string;
  vibe: string;
  bitrate?: string;
  url: string;
  fallbackUrl?: string;
  accent: string;
}

export interface FmRegionMeta {
  id: FmRegion;
  label: string;
  shortLabel: string;
  accent: string;
}

export type AmbientKind = 'rain' | 'pink' | 'waves' | 'drone';

export interface AmbientChannel {
  id: AmbientKind;
  code: string;
  name: string;
  desc: string;
  accent: string;
}

export type MusicPlatform = 'netease' | 'qq' | 'spotify' | 'apple' | 'stream';

export interface CustomAudioSource {
  id: string;
  title: string;
  platform: MusicPlatform;
  rawUrl: string;
  embedUrl?: string;
  appUrl?: string;
  streamUrl?: string;
  note?: string;
}

export interface MediaSessionOptions {
  title: string;
  artist?: string;
  album?: string;
  playbackState?: 'none' | 'paused' | 'playing';
  onPlay?: () => void;
  onPause?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}

export const FM_REGIONS: FmRegionMeta[] = [
  { id: 'na', label: '北美现场 · North America', shortLabel: '北美 FM', accent: '#00f0ff' },
  { id: 'eu', label: '欧洲电台 · Europe', shortLabel: '欧洲 FM', accent: '#ffb84d' },
  { id: 'asia', label: '亚太精选 · Asia-Pacific', shortLabel: '亚太 FM', accent: '#2ef2a4' },
  { id: 'vice', label: 'Vice 霓虹 · Synthwave', shortLabel: 'VICE', accent: '#ff2e93' },
];

export const FM_STATIONS: FmStation[] = [
  // North America (40)
  {
    id: 'kexp',
    freq: '90.3',
    name: 'KEXP Seattle',
    city: '西雅图 · 美国',
    region: 'na',
    zh: '北美独立',
    vibe: '独立摇滚 / 另类现场',
    bitrate: '160k',
    url: 'https://kexp.streamguys1.com/kexp160.aac',
    fallbackUrl: 'https://streams.kcrw.com/e24_mp3',
    accent: '#ff7a45',
  },
  {
    id: 'kcrw',
    freq: '89.9',
    name: 'KCRW Eclectic24',
    city: '洛杉矶 · 美国',
    region: 'na',
    zh: '北美精选',
    vibe: '加州精选 · 24h 发现好歌',
    bitrate: '192k',
    url: 'https://streams.kcrw.com/e24_mp3',
    fallbackUrl: 'https://kexp.streamguys1.com/kexp160.aac',
    accent: '#00f0ff',
  },
  {
    id: 'rp_main',
    freq: '95.5',
    name: 'Radio Paradise Main',
    city: '加州 · 美国',
    region: 'na',
    zh: '320K 发烧',
    vibe: '传奇无广告发烧全能精选 · 摇滚/世界/电子',
    bitrate: '320k',
    url: 'https://stream.radioparadise.com/aac-320',
    fallbackUrl: 'https://stream.radioparadise.com/mellow-128',
    accent: '#2ef2a4',
  },
  {
    id: 'radioparadise',
    freq: '95.1',
    name: 'Radio Paradise Mellow',
    city: '加州 · 美国',
    region: 'na',
    zh: '加州松弛',
    vibe: '无广告舒缓精选 · 摇滚民谣',
    bitrate: '128k',
    url: 'https://stream.radioparadise.com/mellow-128',
    fallbackUrl: 'https://stream.radioparadise.com/aac-320',
    accent: '#2ef2a4',
  },
  {
    id: 'rp_rock',
    freq: '95.9',
    name: 'Radio Paradise Rock',
    city: '加州 · 美国',
    region: 'na',
    zh: '320K 摇滚',
    vibe: '无广告发烧经典摇滚与另类精选',
    bitrate: '320k',
    url: 'https://stream.radioparadise.com/rock-320',
    fallbackUrl: 'https://stream.radioparadise.com/aac-320',
    accent: '#ff7a45',
  },
  {
    id: 'rp_global',
    freq: '96.1',
    name: 'Radio Paradise Global',
    city: '加州 · 美国',
    region: 'na',
    zh: '320K 世界',
    vibe: '无广告世界音乐跨文化融合精选',
    bitrate: '320k',
    url: 'https://stream.radioparadise.com/global-320',
    fallbackUrl: 'https://stream.radioparadise.com/aac-320',
    accent: '#38bdf8',
  },
  {
    id: 'wnyc',
    freq: '93.9',
    name: 'WNYC New York',
    city: '纽约 · 美国',
    region: 'na',
    zh: '北美英语',
    vibe: '纽约公共电台 · 文化与访谈',
    bitrate: '128k',
    url: 'https://fm939.wnyc.org/wnycfm-web',
    fallbackUrl: 'https://npr-ice.streamguys1.com/live.mp3',
    accent: '#f59e0b',
  },
  {
    id: 'npr',
    freq: '90.9',
    name: 'NPR Live',
    city: '华盛顿 · 美国',
    region: 'na',
    zh: '北美新闻',
    vibe: '美国国家公共广播 · 英语磨耳',
    bitrate: '128k',
    url: 'https://npr-ice.streamguys1.com/live.mp3',
    fallbackUrl: 'https://fm939.wnyc.org/wnycfm-web',
    accent: '#38bdf8',
  },
  {
    id: 'wqxr',
    freq: '105.9',
    name: 'WQXR New York',
    city: '纽约 · 美国',
    region: 'na',
    zh: '纽约古典',
    vibe: '纽约旗舰古典音乐公共广播台',
    bitrate: '128k',
    url: 'https://stream.wqxr.org/wqxr-web',
    fallbackUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KUSCMP128.mp3',
    accent: '#ffb84d',
  },
  {
    id: 'kusc',
    freq: '91.5',
    name: 'KUSC Classical LA',
    city: '洛杉矶 · 美国',
    region: 'na',
    zh: '加州古典',
    vibe: '南加大经典古典乐 · 温暖舒缓',
    bitrate: '128k',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KUSCMP128.mp3',
    fallbackUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KUSCAAC96.aac',
    accent: '#a78bfa',
  },
  {
    id: 'wxpn',
    freq: '88.5',
    name: 'WXPN Philadelphia',
    city: '费城 · 美国',
    region: 'na',
    zh: '宾大独立',
    vibe: '宾夕法尼亚大学公共台 · 民谣与另类摇滚',
    bitrate: '128k',
    url: 'https://wxpnhi.xpn.org/xpnhi',
    fallbackUrl: 'https://current.stream.publicradio.org/current.mp3',
    accent: '#f97316',
  },
  {
    id: 'thecurrent',
    freq: '89.3',
    name: 'The Current MPR',
    city: '明尼阿波利斯 · 美国',
    region: 'na',
    zh: '北美另类',
    vibe: '明尼苏达知名独立摇滚与新锐乐队发现台',
    bitrate: '128k',
    url: 'https://current.stream.publicradio.org/current.mp3',
    fallbackUrl: 'https://wxpnhi.xpn.org/xpnhi',
    accent: '#ec4899',
  },
  {
    id: 'groovesalad',
    freq: '94.5',
    name: 'SomaFM Groove Salad',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '旧金山电台',
    vibe: '经典弛放电子 · 自由漫游',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#2ef2a4',
  },
  {
    id: 'defcon',
    freq: '104.2',
    name: 'SomaFM DEF CON',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '硅谷极客',
    vibe: '极客终端 · 系统攻关专注',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/defcon-128-mp3',
    accent: '#38bdf8',
  },
  {
    id: 'deepspace',
    freq: '88.9',
    name: 'SomaFM Deep Space',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '深度阅读',
    vibe: '太空氛围 · 精读论文不打扰',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/deepspaceone-128-mp3',
    accent: '#a78bfa',
  },
  {
    id: 'sonicuniverse',
    freq: '94.7',
    name: 'SomaFM Sonic Universe',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '现代爵士',
    vibe: '前卫 Nu-Jazz 与现代跨界爵士',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/sonicuniverse-128-mp3',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    accent: '#f59e0b',
  },
  {
    id: 'somafm_lush',
    freq: '94.9',
    name: 'SomaFM Lush',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '梦幻电子',
    vibe: '柔美空灵人声电子 · 深夜松弛',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/lush-128-mp3',
    fallbackUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#ec4899',
  },
  {
    id: 'secretagent',
    freq: '94.1',
    name: 'SomaFM Secret Agent',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '特工爵士',
    vibe: '007 间谍电影感 Lounge 爵士 · 写代码很带感',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/secretagent-128-mp3',
    fallbackUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#ffb84d',
  },
  {
    id: 'indiepop',
    freq: '94.3',
    name: 'SomaFM Indie Pop Rocks!',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '独立流行',
    vibe: '清爽明快独立流行与吉他摇滚精选',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/indiepop-128-mp3',
    fallbackUrl: 'https://kexp.streamguys1.com/kexp160.aac',
    accent: '#00f0ff',
  },
  {
    id: 'dronezone',
    freq: '88.7',
    name: 'SomaFM Drone Zone',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '深空冥想',
    vibe: '零鼓点极简空灵氛围 · 极度专注心流',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/dronezone-128-mp3',
    fallbackUrl: 'https://ice1.somafm.com/deepspaceone-128-mp3',
    accent: '#818cf8',
  },
  {
    id: 'rp_beyond',
    freq: '96.3',
    name: 'Radio Paradise Beyond',
    city: '加州 · 美国',
    region: 'na',
    zh: '320K 另类',
    vibe: '无广告发烧奇幻融合与实验精选 · 320k',
    bitrate: '320k',
    url: 'https://stream.radioparadise.com/beyond-320',
    fallbackUrl: 'https://stream.radioparadise.com/aac-320',
    accent: '#c084fc',
  },
  {
    id: 'kcrw_live',
    freq: '89.7',
    name: 'KCRW 89.9 Live',
    city: '洛杉矶 · 美国',
    region: 'na',
    zh: '洛杉矶直播',
    vibe: '南加州旗舰公共台 · 音乐策展与文化访谈',
    bitrate: '192k',
    url: 'https://streams.kcrw.com/kcrw_mp3',
    fallbackUrl: 'https://streams.kcrw.com/e24_mp3',
    accent: '#38bdf8',
  },
  {
    id: 'kmhd',
    freq: '89.1',
    name: 'KMHD Jazz Radio',
    city: '波特兰 · 美国',
    region: 'na',
    zh: '256K 爵士',
    vibe: '波特兰 256k 黄金爵士与灵魂乐发现台',
    bitrate: '256k',
    url: 'https://ais-sa3.cdnstream1.com/2442_128.aac',
    fallbackUrl: 'https://wwoz-sc.streamguys1.com/wwoz-hi.mp3',
    accent: '#f59e0b',
  },
  {
    id: 'wwoz',
    freq: '90.7',
    name: 'WWOZ New Orleans',
    city: '新奥尔良 · 美国',
    region: 'na',
    zh: '爵士之都',
    vibe: '新奥尔良传奇社区台 · 爵士/蓝调/Funk 现场',
    bitrate: '128k',
    url: 'https://wwoz-sc.streamguys1.com/wwoz-hi.mp3',
    fallbackUrl: 'https://ais-sa3.cdnstream1.com/2442_128.aac',
    accent: '#fb923c',
  },
  {
    id: 'wfmt',
    freq: '98.7',
    name: 'WFMT Classical',
    city: '芝加哥 · 美国',
    region: 'na',
    zh: '芝加哥古典',
    vibe: '芝加哥殿堂级古典音乐与交响现场广播',
    bitrate: '128k',
    url: 'https://wfmt.streamguys1.com/main-mp3',
    fallbackUrl: 'https://stream.wqxr.org/wqxr-web',
    accent: '#ffb84d',
  },
  {
    id: 'wcpe',
    freq: '89.7',
    name: 'WCPE The Classical Station',
    city: '北卡 · 美国',
    region: 'na',
    zh: '纯净古典',
    vibe: '24 小时零商业广告听众资助古典音乐电台',
    bitrate: '128k',
    url: 'https://audio-mp3.ibiblio.org/wcpe.mp3',
    fallbackUrl: 'https://wfmt.streamguys1.com/main-mp3',
    accent: '#a78bfa',
  },
  {
    id: 'wbez',
    freq: '91.5',
    name: 'WBEZ Chicago NPR',
    city: '芝加哥 · 美国',
    region: 'na',
    zh: '芝加哥 NPR',
    vibe: '芝加哥公共新闻与深度播客 · This American Life 发源台',
    bitrate: '128k',
    url: 'https://stream.wbez.org/wbez128.mp3',
    fallbackUrl: 'https://npr-ice.streamguys1.com/live.mp3',
    accent: '#38bdf8',
  },
  {
    id: 'wfmu',
    freq: '91.1',
    name: 'WFMU Freeform',
    city: '新泽西 · 美国',
    region: 'na',
    zh: '自由实验',
    vibe: '全美历史最悠久独立自由策展电台 · 零规则选曲',
    bitrate: '128k',
    url: 'https://stream0.wfmu.org/freeform-128k',
    fallbackUrl: 'https://stream0.wfmu.org/rocknsoul',
    accent: '#ff2e93',
  },
  {
    id: 'wfmu_rock',
    freq: '91.3',
    name: "WFMU Rock'n'Soul",
    city: '新泽西 · 美国',
    region: 'na',
    zh: '灵魂摇滚',
    vibe: '复古灵魂乐、车库摇滚与黑胶掘金专台',
    bitrate: '128k',
    url: 'https://stream0.wfmu.org/rocknsoul',
    fallbackUrl: 'https://stream0.wfmu.org/freeform-128k',
    accent: '#f43f5e',
  },
  {
    id: 'cbcmusic',
    freq: '94.1',
    name: 'CBC Music Toronto',
    city: '多伦多 · 加拿大',
    region: 'na',
    zh: '加拿大精选',
    vibe: '加拿大国家广播公司音乐台 · 古典与独立融合',
    bitrate: '128k',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CBLFM_CBC.mp3',
    fallbackUrl: 'https://ais-sa1.streamon.fm/7000_48k.aac',
    accent: '#ef4444',
  },
  {
    id: 'ckua',
    freq: '94.9',
    name: 'CKUA Radio Network',
    city: '阿尔伯塔 · 加拿大',
    region: 'na',
    zh: '枫叶公共台',
    vibe: '1927 年创立加拿大公共音乐台 · 民谣/蓝调/爵士',
    bitrate: '96k',
    url: 'https://ais-sa1.streamon.fm/7000_48k.aac',
    fallbackUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CBLFM_CBC.mp3',
    accent: '#f97316',
  },
  {
    id: 'wnxp',
    freq: '91.1',
    name: 'WNXP Nashville',
    city: '纳什维尔 · 美国',
    region: 'na',
    zh: '音乐之城',
    vibe: '纳什维尔独立音乐发现台 · 现场与新锐创作',
    bitrate: '96k',
    url: 'https://wpln.streamguys1.com/wnxpfm.mp3',
    fallbackUrl: 'https://kexp.streamguys1.com/kexp160.aac',
    accent: '#00f0ff',
  },
  {
    id: 'wkcr',
    freq: '89.9',
    name: 'WKCR Columbia NY',
    city: '纽约 · 哥大',
    region: 'na',
    zh: '哥大爵士',
    vibe: '哥伦比亚大学传奇学生台 · 硬核爵士与档案古典',
    bitrate: '160k',
    url: 'https://wkcr.streamguys1.com/live',
    fallbackUrl: 'https://stream.wqxr.org/wqxr-web',
    accent: '#60a5fa',
  },
  {
    id: 'wmbr',
    freq: '88.1',
    name: 'WMBR MIT Radio',
    city: '剑桥 · MIT',
    region: 'na',
    zh: 'MIT 校园台',
    vibe: '麻省理工学院独立电台 · 电子、后摇与极客选曲',
    bitrate: '128k',
    url: 'https://wmbr.org:8002/hi',
    fallbackUrl: 'https://stream0.wfmu.org/freeform-128k',
    accent: '#2ef2a4',
  },
  {
    id: 'kalx',
    freq: '90.7',
    name: 'KALX UC Berkeley',
    city: '伯克利 · 美国',
    region: 'na',
    zh: '伯克利独立',
    vibe: 'UC Berkeley 校园先锋电台 · 湾区地下与独立摇滚',
    bitrate: '128k',
    url: 'https://stream.kalx.berkeley.edu:8443/kalx-128.mp3',
    fallbackUrl: 'https://kexp.streamguys1.com/kexp160.aac',
    accent: '#fbbf24',
  },
  {
    id: 'wprb',
    freq: '103.3',
    name: 'WPRB Princeton',
    city: '普林斯顿 · 美国',
    region: 'na',
    zh: '普林斯顿台',
    vibe: '普林斯顿独立非商业广播 · 先锋另类与学院派选曲',
    bitrate: '96k',
    url: 'https://wprb.streamguys1.com/live',
    fallbackUrl: 'https://wxpnhi.xpn.org/xpnhi',
    accent: '#f97316',
  },
  {
    id: 'somafm_fluid',
    freq: '94.4',
    name: 'SomaFM Fluid',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '纯音嘻哈',
    vibe: '器乐 Hip-Hop / 液体节拍 · 顺滑写代码专享',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/fluid-128-mp3',
    fallbackUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#00f0ff',
  },
  {
    id: 'somafm_seven',
    freq: '94.6',
    name: 'SomaFM Seven Inch Soul',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '黑胶灵魂',
    vibe: '160k 经典 45 转黑胶复古灵魂乐与摩城律动',
    bitrate: '160k',
    url: 'https://ice1.somafm.com/7soul-128-mp3',
    fallbackUrl: 'https://wwoz-sc.streamguys1.com/wwoz-hi.mp3',
    accent: '#ffb84d',
  },
  {
    id: 'somafm_beat',
    freq: '94.8',
    name: 'SomaFM Beat Blender',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '深屋节拍',
    vibe: 'Deep House 与弛放 Downtempo 深夜节拍混音',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/beatblender-128-mp3',
    fallbackUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#2ef2a4',
  },
  {
    id: 'somafm_folk',
    freq: '94.2',
    name: 'SomaFM Folk Forward',
    city: '旧金山 · 美国',
    region: 'na',
    zh: '独立民谣',
    vibe: '温暖原声吉他 · 现代 Indie Folk 与经典民谣',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/folkfwd-128-mp3',
    fallbackUrl: 'https://stream.radioparadise.com/mellow-128',
    accent: '#34d399',
  },

  // Europe (30)
  {
    id: 'nts1',
    freq: '100.1',
    name: 'NTS Radio 1',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '伦敦先锋',
    vibe: '伦敦地下先锋 · 电子/爵士/实验',
    bitrate: '192k',
    url: 'https://stream-relay-geo.ntslive.net/stream',
    fallbackUrl: 'https://stream-relay-geo.ntslive.net/stream2',
    accent: '#ff2e93',
  },
  {
    id: 'nts2',
    freq: '100.3',
    name: 'NTS Radio 2',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '伦敦先锋2',
    vibe: 'NTS 二台 · 全球独立音乐人策展现场',
    bitrate: '256k',
    url: 'https://stream-relay-geo.ntslive.net/stream2',
    fallbackUrl: 'https://stream-relay-geo.ntslive.net/stream',
    accent: '#f43f5e',
  },
  {
    id: 'soho',
    freq: '100.5',
    name: 'Soho Radio London',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '伦敦 320K',
    vibe: '伦敦苏豪区独立电台 · 320k 现场选曲',
    bitrate: '320k',
    url: 'https://sohoradiomusic.doughunt.co.uk:8010/320mp3',
    fallbackUrl: 'https://stream-relay-geo.ntslive.net/stream',
    accent: '#00f0ff',
  },
  {
    id: 'classicfm',
    freq: '100.9',
    name: 'Classic FM UK',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '英国古典',
    vibe: '英国经典古典乐 · 优雅提神',
    bitrate: '128k',
    url: 'https://media-ice.musicradio.com/ClassicFMMP3',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128',
    accent: '#ffb84d',
  },
  {
    id: 'bbcworld',
    freq: '99.5',
    name: 'BBC World Service',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '英音磨耳',
    vibe: 'BBC 全球英音新闻与深度纪实',
    bitrate: '128k',
    url: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service',
    accent: '#ef4444',
  },
  {
    id: 'tsfjazz',
    freq: '89.5',
    name: 'TSF Jazz Paris',
    city: '巴黎 · 法国',
    region: 'eu',
    zh: '巴黎爵士',
    vibe: '巴黎最具代表性的黄金爵士乐电台',
    bitrate: '128k',
    url: 'https://tsfjazz.ice.infomaniak.ch/tsfjazz-high.mp3',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    accent: '#f59e0b',
  },
  {
    id: 'radionova',
    freq: '101.5',
    name: 'Radio Nova Paris',
    city: '巴黎 · 法国',
    region: 'eu',
    zh: '巴黎先锋',
    vibe: '法式先锋选曲 · Funk / Soul / 电子漫游',
    bitrate: '128k',
    url: 'https://novazz.ice.infomaniak.ch/novazz-128.mp3',
    fallbackUrl: 'https://stream-relay-geo.ntslive.net/stream',
    accent: '#ff7a45',
  },
  {
    id: 'swissjazz',
    freq: '91.8',
    name: 'Radio Swiss Jazz',
    city: '巴塞尔 · 瑞士',
    region: 'eu',
    zh: '欧洲爵士',
    vibe: '瑞士零广告纯正爵士乐',
    bitrate: '128k',
    url: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    fallbackUrl: 'https://ice1.somafm.com/sonicuniverse-128-mp3',
    accent: '#f59e0b',
  },
  {
    id: 'swissclassic',
    freq: '92.6',
    name: 'Radio Swiss Classic',
    city: '巴塞尔 · 瑞士',
    region: 'eu',
    zh: '书房古典',
    vibe: '瑞士零广告书房古典',
    bitrate: '128k',
    url: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128',
    fallbackUrl: 'https://media-ice.musicradio.com/ClassicFMMP3',
    accent: '#a78bfa',
  },
  {
    id: 'swisspop',
    freq: '93.2',
    name: 'Radio Swiss Pop',
    city: '巴塞尔 · 瑞士',
    region: 'eu',
    zh: '瑞士流行',
    vibe: '瑞士零广告高品质欧美流行精选',
    bitrate: '128k',
    url: 'https://stream.srg-ssr.ch/m/rsp/mp3_128',
    fallbackUrl: 'https://stream.radioparadise.com/aac-320',
    accent: '#2ef2a4',
  },
  {
    id: 'npoklassiek',
    freq: '98.9',
    name: 'NPO Klassiek',
    city: '希尔弗瑟姆 · 荷兰',
    region: 'eu',
    zh: '荷兰古典',
    vibe: '荷兰国家公共古典台 · 192k 音乐厅质感',
    bitrate: '192k',
    url: 'https://icecast.omroep.nl/radio4-bb-mp3',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128',
    accent: '#38bdf8',
  },
  {
    id: 'veniceclassic',
    freq: '102.3',
    name: 'Venice Classic Radio',
    city: '威尼斯 · 意大利',
    region: 'eu',
    zh: '威尼斯古典',
    vibe: '意大利威尼斯零广告巴洛克与浪漫派古典',
    bitrate: '128k',
    url: 'https://uk2.streamingpulse.com/ssl/vcr1',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128',
    accent: '#ffb84d',
  },
  {
    id: 'fluxfm',
    freq: '100.6',
    name: 'FluxFM Berlin',
    city: '柏林 · 德国',
    region: 'eu',
    zh: '柏林 320K',
    vibe: '柏林独立另类摇滚与先锋电子 · 320k',
    bitrate: '320k',
    url: 'https://streams.fluxfm.de/live/mp3-320/streams.fluxfm.de/',
    fallbackUrl: 'https://lofi.stream.laut.fm/lofi',
    accent: '#ff2e93',
  },
  {
    id: 'fluxjazz',
    freq: '106.8',
    name: 'FluxFM Jazzradio',
    city: '柏林 · 德国',
    region: 'eu',
    zh: '柏林爵士',
    vibe: '柏林 320k 都市爵士与酸爵士专台',
    bitrate: '320k',
    url: 'https://streams.fluxfm.de/jazzradio/mp3-320/streams.fluxfm.de/',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    accent: '#f59e0b',
  },
  {
    id: 'lofi',
    freq: '96.4',
    name: 'LO-FI Study Berlin',
    city: '柏林 · 德国',
    region: 'eu',
    zh: '德国 Lo-Fi',
    vibe: '论文伴写 · Lo-Fi Chillhop',
    bitrate: '128k',
    url: 'https://lofi.stream.laut.fm/lofi',
    fallbackUrl: 'https://streams.fluxfm.de/Chillhop/mp3-320/streams.fluxfm.de/',
    accent: '#00f0ff',
  },
  {
    id: 'rinsefm',
    freq: '106.8',
    name: 'Rinse FM London',
    city: '伦敦 · 英国',
    region: 'eu',
    zh: '伦敦地下',
    vibe: '英国传奇地下电子与 UK Garage / Bass 文化中心',
    bitrate: '128k',
    url: 'https://admin.stream.rinse.fm/proxy/rinse_uk/stream',
    fallbackUrl: 'https://stream-relay-geo.ntslive.net/stream',
    accent: '#ff2e93',
  },
  {
    id: 'jazzradio_fr',
    freq: '97.3',
    name: 'Jazz Radio France',
    city: '里昂 · 法国',
    region: 'eu',
    zh: '法式爵士',
    vibe: '法国 192k 丝滑爵士、蓝调与复古灵魂精选',
    bitrate: '192k',
    url: 'https://jazzradio.ice.infomaniak.ch/jazzradio-high.mp3',
    fallbackUrl: 'https://tsfjazz.ice.infomaniak.ch/tsfjazz-high.mp3',
    accent: '#f59e0b',
  },
  {
    id: 'radiomeuh',
    freq: '101.2',
    name: 'Radio Meuh Alps',
    city: '阿尔卑斯 · 法国',
    region: 'eu',
    zh: '雪山弛放',
    vibe: '法国雪山独立口碑台 · 零广告 Funk / Groove / Indie',
    bitrate: '128k',
    url: 'https://radiomeuh.ice.infomaniak.ch/radiomeuh-128.mp3',
    fallbackUrl: 'https://novazz.ice.infomaniak.ch/novazz-128.mp3',
    accent: '#2ef2a4',
  },
  {
    id: 'couleur3',
    freq: '104.2',
    name: 'RTS Couleur 3',
    city: '洛桑 · 瑞士',
    region: 'eu',
    zh: '瑞士先锋',
    vibe: '瑞士法语区独立青年电台 · 电子、摇滚与另类',
    bitrate: '128k',
    url: 'https://stream.srg-ssr.ch/m/couleur3/mp3_128',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsp/mp3_128',
    accent: '#ec4899',
  },
  {
    id: 'oe1',
    freq: '92.0',
    name: 'ORF Ö1 Vienna',
    city: '维也纳 · 奥地利',
    region: 'eu',
    zh: '维也纳古典',
    vibe: '音乐之都维也纳国家文化与古典音乐广播 · 192k',
    bitrate: '192k',
    url: 'https://orf-live.ors-shoutcast.at/oe1-q2a',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128',
    accent: '#ffb84d',
  },
  {
    id: 'fm4',
    freq: '103.8',
    name: 'ORF FM4 Vienna',
    city: '维也纳 · 奥地利',
    region: 'eu',
    zh: '维也纳另类',
    vibe: '奥地利英德双语另类摇滚与独立电子标志台 · 192k',
    bitrate: '192k',
    url: 'https://orf-live.ors-shoutcast.at/fm4-q2a',
    fallbackUrl: 'https://streams.fluxfm.de/live/mp3-320/streams.fluxfm.de/',
    accent: '#00f0ff',
  },
  {
    id: 'dr_p8',
    freq: '99.1',
    name: 'DR P8 Jazz',
    city: '哥本哈根 · 丹麦',
    region: 'eu',
    zh: '北欧爵士',
    vibe: '丹麦国家广播北欧气质纯正爵士与现代蓝调',
    bitrate: '128k',
    url: 'https://live-icy.dr.dk/A/A22H.mp3',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    accent: '#38bdf8',
  },
  {
    id: 'yle_klass',
    freq: '94.0',
    name: 'Yle Klassinen',
    city: '赫尔辛基 · 芬兰',
    region: 'eu',
    zh: '芬兰古典',
    vibe: '芬兰国家广播 24 小时极简清冽古典乐专台',
    bitrate: '128k',
    url: 'https://icecast.live.yle.fi/radio/YleKlassinen/icecast.audio',
    fallbackUrl: 'https://icecast.omroep.nl/radio4-bb-mp3',
    accent: '#60a5fa',
  },
  {
    id: 'concertz_jazz',
    freq: '97.9',
    name: 'Concertzender Jazz',
    city: '乌得勒支 · 荷兰',
    region: 'eu',
    zh: '荷兰 256K',
    vibe: '荷兰 256k 深度发烧爵士与跨界即兴专题台',
    bitrate: '256k',
    url: 'https://streams.greenhost.nl:8006/jazz',
    fallbackUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
    accent: '#f59e0b',
  },
  {
    id: 'npo_3fm',
    freq: '96.8',
    name: 'NPO 3FM',
    city: '希尔弗瑟姆 · 荷兰',
    region: 'eu',
    zh: '荷兰另类',
    vibe: '荷兰国家公共流行与另类独立音乐台 · 192k',
    bitrate: '192k',
    url: 'https://icecast.omroep.nl/3fm-bb-mp3',
    fallbackUrl: 'https://icecast.omroep.nl/radio4-bb-mp3',
    accent: '#f97316',
  },
  {
    id: 'klara',
    freq: '90.4',
    name: 'VRT Klara',
    city: '布鲁塞尔 · 比利时',
    region: 'eu',
    zh: '比利时古典',
    vibe: '比利时国家古典、爵士与世界音乐人文广播',
    bitrate: '128k',
    url: 'https://icecast.vrtcdn.be/klara-high.mp3',
    fallbackUrl: 'https://icecast.omroep.nl/radio4-bb-mp3',
    accent: '#a78bfa',
  },
  {
    id: 'rai_r3',
    freq: '102.8',
    name: 'RAI Radio 3 Classica',
    city: '罗马 · 意大利',
    region: 'eu',
    zh: '意大利 256K',
    vibe: '意大利国家广播 256k 歌剧、室内乐与交响精粹',
    bitrate: '256k',
    url: 'https://icestreaming.rai.it/5.mp3',
    fallbackUrl: 'https://uk2.streamingpulse.com/ssl/vcr1',
    accent: '#fbbf24',
  },
  {
    id: 'br_klassik',
    freq: '103.2',
    name: 'BR-KLASSIK Munich',
    city: '慕尼黑 · 德国',
    region: 'eu',
    zh: '慕尼黑 256K',
    vibe: '巴伐利亚广播交响乐团母台 · 256k 殿堂古典',
    bitrate: '256k',
    url: 'https://dispatcher.rndfnk.com/br/brklassik/live/mp3/high',
    fallbackUrl: 'https://orf-live.ors-shoutcast.at/oe1-q2a',
    accent: '#38bdf8',
  },
  {
    id: 'wdr_cosmo',
    freq: '103.3',
    name: 'WDR COSMO',
    city: '科隆 · 德国',
    region: 'eu',
    zh: '全球律动',
    vibe: '德国西德广播 · Global Pop、Afrobeat 与跨界节奏',
    bitrate: '128k',
    url: 'https://wdr-cosmo-live.icecastssl.wdr.de/wdr/cosmo/live/mp3/128/stream.mp3',
    fallbackUrl: 'https://streams.fluxfm.de/live/mp3-320/streams.fluxfm.de/',
    accent: '#2ef2a4',
  },
  {
    id: 'flux_chillhop',
    freq: '104.6',
    name: 'FluxFM Chillhop',
    city: '柏林 · 德国',
    region: 'eu',
    zh: '320K 伴写',
    vibe: '柏林 320k 顺滑 Chillhop / Lo-Fi 深度专注专台',
    bitrate: '320k',
    url: 'https://streams.fluxfm.de/Chillhop/mp3-320/streams.fluxfm.de/',
    fallbackUrl: 'https://lofi.stream.laut.fm/lofi',
    accent: '#00f0ff',
  },

  // Asia-Pacific (14)
  {
    id: 'shonan',
    freq: '78.9',
    name: 'Shonan Beach FM',
    city: '湘南 · 日本',
    region: 'asia',
    zh: '湘南海风',
    vibe: '传奇日本湘南海岸爵士 / Bossa Nova / City Pop',
    bitrate: '192k',
    url: 'https://shonanbeachfm.out.airtime.pro/shonanbeachfm_c',
    fallbackUrl: 'https://shonanbeachfm.out.airtime.pro/shonanbeachfm_a',
    accent: '#00f0ff',
  },
  {
    id: 'citypop',
    freq: '80.1',
    name: 'Asia DREAM City Pop',
    city: '东京 · 日本',
    region: 'asia',
    zh: '东京 CityPop',
    vibe: '80s 东京夜景都市浪漫 City Pop 专台',
    bitrate: '128k',
    url: 'https://kathy.torontocast.com:3060/stream',
    fallbackUrl: 'https://listen.moe/fallback',
    accent: '#ff2e93',
  },
  {
    id: 'listen_jpop',
    freq: '81.3',
    name: 'Big B Radio J-Pop',
    city: '东京 · 日本',
    region: 'asia',
    zh: '日系 192K',
    vibe: '192k 高清日系流行、ACG 与独立日音 24h 连播',
    bitrate: '192k',
    url: 'https://antares.dribbcast.com/proxy/jpop?mp=/s',
    fallbackUrl: 'https://kathy.torontocast.com:3560/stream',
    accent: '#ec4899',
  },
  {
    id: 'jpop_power',
    freq: '82.5',
    name: 'J-Pop Powerplay',
    city: '东京 · 日本',
    region: 'asia',
    zh: '日本热单',
    vibe: '东京 24h 当红 J-Pop 人气热单连播',
    bitrate: '128k',
    url: 'https://kathy.torontocast.com:3560/stream',
    fallbackUrl: 'https://antares.dribbcast.com/proxy/jpop?mp=/s',
    accent: '#ff7a45',
  },
  {
    id: 'listen_kpop',
    freq: '83.7',
    name: 'Big B Radio K-Pop',
    city: '首尔 · 韩国',
    region: 'asia',
    zh: '韩流 192K',
    vibe: '首尔 192k K-Pop 热单与韩系 R&B 精选',
    bitrate: '192k',
    url: 'https://antares.dribbcast.com/proxy/kpop?mp=/s',
    fallbackUrl: 'https://boxradio-edge-00.streamafrica.net/kpop',
    accent: '#a78bfa',
  },
  {
    id: 'rthk2',
    freq: '94.8',
    name: 'RTHK Radio 2',
    city: '香港 · 中国',
    region: 'asia',
    zh: '香港港乐',
    vibe: '香港电台第二台 · 粤语流行音乐与文化广播',
    bitrate: '128k',
    url: 'https://stm1.rthk.hk/radio2',
    fallbackUrl: 'https://stm1.rthk.hk/radio4',
    accent: '#2ef2a4',
  },
  {
    id: 'rthk4',
    freq: '97.6',
    name: 'RTHK Radio 4',
    city: '香港 · 中国',
    region: 'asia',
    zh: '香港古典',
    vibe: '香港电台第四台 · 粤英双语高雅古典乐',
    bitrate: '128k',
    url: 'https://stm1.rthk.hk/radio4',
    fallbackUrl: 'https://stm1.rthk.hk/radio2',
    accent: '#ffb84d',
  },
  {
    id: 'ottava',
    freq: '84.9',
    name: 'OTTAVA Classical Tokyo',
    city: '东京 · 日本',
    region: 'asia',
    zh: '东京古典',
    vibe: '日本唯一 24 小时精选古典乐网络电台 · 舒缓专注',
    bitrate: '128k',
    url: 'https://ottava2.out.airtime.pro/ottava2_a',
    fallbackUrl: 'https://onair.family977.com.tw:8977/live.mp3',
    accent: '#38bdf8',
  },
  {
    id: 'jpop_sakura',
    freq: '85.5',
    name: 'J-Pop Sakura Nostalgic',
    city: '东京 · 日本',
    region: 'asia',
    zh: '昭和怀旧',
    vibe: '80-90 年代经典怀旧日音与黄金时代金曲',
    bitrate: '128k',
    url: 'https://kathy.torontocast.com:3330/stream',
    fallbackUrl: 'https://kathy.torontocast.com:3060/stream',
    accent: '#f472b6',
  },
  {
    id: 'classical_tw',
    freq: '97.7',
    name: 'Classical FM 97.7',
    city: '台中 · 台湾',
    region: 'asia',
    zh: '192K 古典',
    vibe: '台湾 192k 好家庭古典音乐台 · 温润书房伴读',
    bitrate: '192k',
    url: 'https://onair.family977.com.tw:8977/live.mp3',
    fallbackUrl: 'https://stm1.rthk.hk/radio4',
    accent: '#fbbf24',
  },
  {
    id: 'bigb_cpop',
    freq: '88.3',
    name: 'Big B Radio C-Pop',
    city: '华语流行 · 亚太',
    region: 'asia',
    zh: '华语金曲',
    vibe: '24 小时国粤语流行热单与华语独立创作精选',
    bitrate: '128k',
    url: 'https://antares.dribbcast.com/proxy/cpop?mp=/s',
    fallbackUrl: 'https://stm1.rthk.hk/radio2',
    accent: '#ff7a45',
  },
  {
    id: 'fbi_syd',
    freq: '94.5',
    name: 'FBi Radio Sydney',
    city: '悉尼 · 澳大利亚',
    region: 'asia',
    zh: '悉尼独立',
    vibe: '澳大利亚悉尼先锋独立音乐与本地电子文化台',
    bitrate: '128k',
    url: 'https://streamer.fbiradio.com/stream',
    fallbackUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/3PBS_FMAAC.aac',
    accent: '#00f0ff',
  },
  {
    id: 'pbs_melb',
    freq: '106.7',
    name: 'PBS 106.7FM Melbourne',
    city: '墨尔本 · 澳大利亚',
    region: 'asia',
    zh: '墨尔本爵士',
    vibe: '墨尔本传奇社区台 · 爵士、灵魂、世界音乐与独立',
    bitrate: '128k',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/3PBS_FMAAC.aac',
    fallbackUrl: 'https://streamer.fbiradio.com/stream',
    accent: '#2ef2a4',
  },
  {
    id: 'bfm_nz',
    freq: '95.0',
    name: '95bFM Auckland',
    city: '奥克兰 · 新西兰',
    region: 'asia',
    zh: '新西兰另类',
    vibe: '奥克兰独立另类电台 · 南半球先锋摇滚与电子',
    bitrate: '128k',
    url: 'https://streams.95bfm.com/stream128',
    fallbackUrl: 'https://streamer.fbiradio.com/stream',
    accent: '#818cf8',
  },

  // Vice Neon (14)
  {
    id: 'nightride',
    freq: '98.3',
    name: 'VICE NIGHTRIDE',
    city: 'Synthwave',
    region: 'vice',
    zh: 'Vice 夜巡',
    vibe: '迈阿密霓虹 · 80s 合成器波',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/nightride.mp3',
    fallbackUrl: 'https://ice1.somafm.com/vaporwaves-128-mp3',
    accent: '#ff2e93',
  },
  {
    id: 'chillsynth',
    freq: '101.7',
    name: 'CHILLSYNTH FM',
    city: 'Synthwave',
    region: 'vice',
    zh: '编码沉浸',
    vibe: '深夜代码 · 柔和合成器',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/chillsynth.mp3',
    fallbackUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    accent: '#00f0ff',
  },
  {
    id: 'datawave',
    freq: '102.9',
    name: 'NIGHTRIDE DATAWAVE',
    city: 'Synthwave',
    region: 'vice',
    zh: '赛博攻关',
    vibe: '320k 赛博数据流 · 写算法与调实验专用',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/datawave.mp3',
    fallbackUrl: 'https://stream.nightride.fm/chillsynth.mp3',
    accent: '#38bdf8',
  },
  {
    id: 'spacesynth',
    freq: '103.5',
    name: 'NIGHTRIDE SPACESYNTH',
    city: 'Synthwave',
    region: 'vice',
    zh: '星际巡航',
    vibe: '320k 复古太空合成器 · 深夜星海漫游',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/spacesynth.mp3',
    fallbackUrl: 'https://stream.nightride.fm/nightride.mp3',
    accent: '#a78bfa',
  },
  {
    id: 'darksynth',
    freq: '105.1',
    name: 'NIGHTRIDE DARKSYNTH',
    city: 'Cyberpunk',
    region: 'vice',
    zh: '高能冲刺',
    vibe: '320k 暗黑赛博合成器 · DDL 冲刺提神',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/darksynth.mp3',
    fallbackUrl: 'https://stream.nightride.fm/nightride.mp3',
    accent: '#ef4444',
  },
  {
    id: 'somafm_vapor',
    freq: '106.3',
    name: 'SomaFM Vaporwaves',
    city: 'Vaporwave',
    region: 'vice',
    zh: '旧金山蒸汽波',
    vibe: '午夜购物中心复古慢摇蒸汽波',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/vaporwaves-128-mp3',
    fallbackUrl: 'https://radio.plaza.one/mp3',
    accent: '#f472b6',
  },
  {
    id: 'vaporplaza',
    freq: '107.9',
    name: 'VAPOR PLAZA',
    city: 'Vaporwave',
    region: 'vice',
    zh: '复古兜风',
    vibe: '80s 复古蒸汽波 · 纯体验兜风',
    bitrate: '128k',
    url: 'https://radio.plaza.one/mp3',
    fallbackUrl: 'https://ice1.somafm.com/vaporwaves-128-mp3',
    accent: '#ec4899',
  },
  {
    id: 'nr_ebsm',
    freq: '105.5',
    name: 'NIGHTRIDE EBSM',
    city: 'Cyberpunk',
    region: 'vice',
    zh: '工业赛博',
    vibe: '320k 电子工业与赛博重拍 · 高压攻关燃料',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/ebsm.mp3',
    fallbackUrl: 'https://stream.nightride.fm/darksynth.mp3',
    accent: '#f43f5e',
  },
  {
    id: 'nr_rekt',
    freq: '105.9',
    name: 'REKT FM D&B',
    city: 'Drum & Bass',
    region: 'vice',
    zh: '320K 鼓打贝斯',
    vibe: '320k 霓虹 Drum & Bass 与 Liquid DnB 疾驰节拍',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/rekt.mp3',
    fallbackUrl: 'https://stream.nightride.fm/rektory.mp3',
    accent: '#00f0ff',
  },
  {
    id: 'nr_rektory',
    freq: '106.1',
    name: 'REKTORY CYBER D&B',
    city: 'Cyberpunk',
    region: 'vice',
    zh: '暗夜疾驰',
    vibe: '320k 硬核赛博 Neurofunk & Cyber DnB 夜间提神',
    bitrate: '320k',
    url: 'https://stream.nightride.fm/rektory.mp3',
    fallbackUrl: 'https://stream.nightride.fm/rekt.mp3',
    accent: '#a855f7',
  },
  {
    id: 'somafm_synphaera',
    freq: '106.7',
    name: 'SomaFM Synphaera',
    city: 'Space Synth',
    region: 'vice',
    zh: '星际合成器',
    vibe: '旧金山深空合成器与模拟电子冥想之旅',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/synphaera-128-mp3',
    fallbackUrl: 'https://stream.nightride.fm/spacesynth.mp3',
    accent: '#38bdf8',
  },
  {
    id: 'somafm_u80s',
    freq: '107.1',
    name: 'SomaFM Underground 80s',
    city: '80s Synth',
    region: 'vice',
    zh: '80年代新浪潮',
    vibe: '经典 80s 英国 Synthpop、New Wave 与复古舞曲',
    bitrate: '128k',
    url: 'https://ice1.somafm.com/u80s-128-mp3',
    fallbackUrl: 'https://streams.fluxfm.de/80er/mp3-320/streams.fluxfm.de/',
    accent: '#ff7a45',
  },
  {
    id: 'laut_synthwave',
    freq: '107.5',
    name: 'SYNTHWAVE RADIO',
    city: 'Retrowave',
    region: 'vice',
    zh: '复古合成波',
    vibe: '24h Outrun / Dreamwave 霓虹公路漫游专台',
    bitrate: '128k',
    url: 'https://synthwave.stream.laut.fm/synthwave',
    fallbackUrl: 'https://stream.nightride.fm/nightride.mp3',
    accent: '#ff2e93',
  },
  {
    id: 'flux_80s',
    freq: '108.0',
    name: 'FLUXFM 80s NEON',
    city: '80s Retro',
    region: 'vice',
    zh: '320K 复古80s',
    vibe: '柏林 320k 80 年代霓虹迪斯科与金曲怀旧巡航',
    bitrate: '320k',
    url: 'https://streams.fluxfm.de/80er/mp3-320/streams.fluxfm.de/',
    fallbackUrl: 'https://ice1.somafm.com/u80s-128-mp3',
    accent: '#fbbf24',
  },
];

export const AMBIENT_CHANNELS: AmbientChannel[] = [
  {
    id: 'rain',
    code: 'AMB-01',
    name: '霓虹夜雨',
    desc: '零流量离线合成 · 窗外细雨与低沉远雷',
    accent: '#38bdf8',
  },
  {
    id: 'pink',
    code: 'AMB-02',
    name: '书房粉噪',
    desc: '柔和粉红噪声 · 屏蔽环境杂音进入心流',
    accent: '#a78bfa',
  },
  {
    id: 'waves',
    code: 'AMB-03',
    name: '迈阿密海浪',
    desc: '慢节拍海岸潮汐 · 神经降噪与午间恢复',
    accent: '#00f0ff',
  },
  {
    id: 'drone',
    code: 'AMB-04',
    name: '深空共振',
    desc: '温暖低频合成器铺底 · 深度阅读与编码',
    accent: '#ff2e93',
  },
];

// ---------------------------------------------------------------------------
// Lazy Web Audio Context & Procedural Generators
// ---------------------------------------------------------------------------

let sharedCtx: AudioContext | null = null;

function ensureAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedCtx) sharedCtx = new AudioCtx();
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    sharedCtx = null;
    return null;
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function createNoiseBuffer(ctx: AudioContext, seconds: number, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (kind === 'pink') {
    // Paul Kellet's refined pink noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }
  } else {
    // Brown noise
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }
  }
  return buffer;
}

interface SynthGraph {
  master: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

function teardownGraph(graph: SynthGraph | null, ctx: AudioContext | null): void {
  if (!graph) return;
  try {
    if (ctx) {
      graph.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
    }
  } catch {
    // ignore
  }
  for (const src of graph.sources) {
    try {
      src.stop();
    } catch {
      // already stopped
    }
    try {
      src.disconnect();
    } catch {
      // ignore
    }
  }
  for (const node of graph.nodes) {
    try {
      node.disconnect();
    } catch {
      // ignore
    }
  }
  try {
    graph.master.disconnect();
  } catch {
    // ignore
  }
}

function buildRainGraph(ctx: AudioContext, volume: number): SynthGraph {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.setTargetAtTime(clamp01(volume) * 0.45, ctx.currentTime, 0.18);
  master.connect(ctx.destination);

  // Layer 1: steady window rain (bandpass pink noise)
  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = createNoiseBuffer(ctx, 4, 'pink');
  rainSrc.loop = true;

  const rainBp = ctx.createBiquadFilter();
  rainBp.type = 'bandpass';
  rainBp.frequency.value = 1150;
  rainBp.Q.value = 0.55;

  const rainShelf = ctx.createBiquadFilter();
  rainShelf.type = 'highshelf';
  rainShelf.frequency.value = 3400;
  rainShelf.gain.value = -8;

  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.9;

  rainSrc.connect(rainBp);
  rainBp.connect(rainShelf);
  rainShelf.connect(rainGain);
  rainGain.connect(master);

  // Layer 2: distant warm rumble (lowpass brown noise + slow LFO)
  const rumbleSrc = ctx.createBufferSource();
  rumbleSrc.buffer = createNoiseBuffer(ctx, 4, 'brown');
  rumbleSrc.loop = true;

  const rumbleLp = ctx.createBiquadFilter();
  rumbleLp.type = 'lowpass';
  rumbleLp.frequency.value = 150;

  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.35;

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.08;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.14;
  lfo.connect(lfoDepth);
  lfoDepth.connect(rumbleGain.gain);

  rumbleSrc.connect(rumbleLp);
  rumbleLp.connect(rumbleGain);
  rumbleGain.connect(master);

  rainSrc.start();
  rumbleSrc.start();
  lfo.start();

  return {
    master,
    sources: [rainSrc, rumbleSrc, lfo],
    nodes: [rainBp, rainShelf, rainGain, rumbleLp, rumbleGain, lfoDepth],
  };
}

class AmbientSynth {
  private mainGraph: SynthGraph | null = null;
  private mainKind: AmbientKind | null = null;
  private mainVolume = 0.45;
  private rainOverlayGraph: SynthGraph | null = null;
  private startSeq = 0;

  async start(kind: AmbientKind, volume = 0.45): Promise<boolean> {
    const seq = ++this.startSeq;
    this.mainVolume = clamp01(volume);
    let ctx: AudioContext | null = null;
    try {
      ctx = ensureAudioCtx();
    } catch {
      return false;
    }
    if (!ctx) return false;

    if (this.mainGraph) {
      teardownGraph(this.mainGraph, ctx);
      this.mainGraph = null;
    }

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (seq !== this.startSeq) return false;
      if (ctx.state !== 'running') return false;

      this.mainKind = kind;
      if (kind === 'rain') {
        this.mainGraph = buildRainGraph(ctx, this.mainVolume);
      } else if (kind === 'pink') {
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.setTargetAtTime(this.mainVolume * 0.4, ctx.currentTime, 0.18);
        master.connect(ctx.destination);

        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, 4, 'pink');
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2100;

        src.connect(lp);
        lp.connect(master);
        src.start();

        this.mainGraph = { master, sources: [src], nodes: [lp] };
      } else if (kind === 'waves') {
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.setTargetAtTime(this.mainVolume * 0.48, ctx.currentTime, 0.25);
        master.connect(ctx.destination);

        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, 5, 'brown');
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        lp.Q.value = 0.7;

        const swellGain = ctx.createGain();
        swellGain.gain.value = 0.6;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.11; // ~9s ocean tide cycle

        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.35;
        lfo.connect(lfoGain);
        lfoGain.connect(swellGain.gain);

        const lfoFreq = ctx.createGain();
        lfoFreq.gain.value = 220;
        lfo.connect(lfoFreq);
        lfoFreq.connect(lp.frequency);

        src.connect(lp);
        lp.connect(swellGain);
        swellGain.connect(master);

        src.start();
        lfo.start();

        this.mainGraph = {
          master,
          sources: [src, lfo],
          nodes: [lp, swellGain, lfoGain, lfoFreq],
        };
      } else {
        // drone: warm detuned analog-style space pad
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.setTargetAtTime(this.mainVolume * 0.28, ctx.currentTime, 0.35);
        master.connect(ctx.destination);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 360;
        lp.Q.value = 1.1;
        lp.connect(master);

        const freqs = [55, 82.41, 110.35, 164.81];
        const sources: AudioScheduledSourceNode[] = [];
        const nodes: AudioNode[] = [lp];

        for (let i = 0; i < freqs.length; i++) {
          const osc = ctx.createOscillator();
          osc.type = i % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.value = freqs[i];
          const g = ctx.createGain();
          g.gain.value = i === 0 ? 0.38 : 0.18;
          osc.connect(g);
          g.connect(lp);
          osc.start();
          sources.push(osc);
          nodes.push(g);
        }

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.07;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 140;
        lfo.connect(lfoDepth);
        lfoDepth.connect(lp.frequency);
        lfo.start();
        sources.push(lfo);
        nodes.push(lfoDepth);

        this.mainGraph = { master, sources, nodes };
      }
      return true;
    } catch {
      teardownGraph(this.mainGraph, ctx);
      this.mainGraph = null;
      this.mainKind = null;
      return false;
    }
  }

  stop(): void {
    this.startSeq += 1;
    const ctx = sharedCtx;
    teardownGraph(this.mainGraph, ctx);
    this.mainGraph = null;
    this.mainKind = null;
  }

  setVolume(v: number): void {
    this.mainVolume = clamp01(v);
    if (!this.mainGraph || !sharedCtx) return;
    const scale =
      this.mainKind === 'drone'
        ? 0.28
        : this.mainKind === 'pink'
          ? 0.4
          : this.mainKind === 'waves'
            ? 0.48
            : 0.45;
    try {
      this.mainGraph.master.gain.setTargetAtTime(
        this.mainVolume * scale,
        sharedCtx.currentTime,
        0.08,
      );
    } catch {
      // ignore
    }
  }

  setRainOverlay(enabled: boolean, volume = 0.28): void {
    const vol = clamp01(volume);
    if (!enabled || vol <= 0.001) {
      teardownGraph(this.rainOverlayGraph, sharedCtx);
      this.rainOverlayGraph = null;
      return;
    }

    let ctx: AudioContext | null = null;
    try {
      ctx = ensureAudioCtx();
    } catch {
      return;
    }
    if (!ctx) return;

    if (this.rainOverlayGraph) {
      try {
        this.rainOverlayGraph.master.gain.setTargetAtTime(vol * 0.42, ctx.currentTime, 0.1);
      } catch {
        // ignore
      }
      return;
    }

    try {
      this.rainOverlayGraph = buildRainGraph(ctx, vol);
    } catch {
      // ignore
    }
  }
}

export const ambientSynth = new AmbientSynth();

/** Short retro GTA FM radio tuning static burst. */
export function playTuneStatic(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    const dur = 0.13;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, dur + 0.02, 'white');

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + dur);
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.01);
  } catch {
    // ignore autoplay restriction
  }
}

// ---------------------------------------------------------------------------
// Smart External Music Link Parser (NetEase / QQ Music VIP / Spotify / Apple / Direct)
// ---------------------------------------------------------------------------

const QQ_HONEST_NOTE =
  'QQ音乐官方限制第三方 iframe 播放 VIP 完整音频，点右侧按钮直接唤起 QQ 音乐 VIP 播放';

function extractHttpUrl(rawInput: string): string | null {
  const match = rawInput.match(/https?:\/\/[^\s"'<>`]+/i);
  if (!match) return null;
  // Strip common trailing punctuation from pasted share text
  const cleaned = match[0].replace(/[),.;!?，。！？；：）］】》」』]+$/g, '');
  try {
    const u = new URL(cleaned);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function extractShareTitle(rawInput: string): string | null {
  const book = rawInput.match(/[《「『【]([^《》「」『』【】]{1,48})[》」』】]/);
  if (book && book[1].trim()) return book[1].trim();
  return null;
}

function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function makeSourceId(platform: MusicPlatform, key: string, fullUrl?: string): string {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'src';
  const digest = fnv1a32Hex(fullUrl || key);
  return `${platform}:${safeKey}_${digest}`;
}

export function parseExternalMusicLink(
  rawInput: string,
  customTitle?: string,
): CustomAudioSource | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  const rawUrl = extractHttpUrl(trimmed);
  if (!rawUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  const hostWithPort = parsed.host.toLowerCase();
  const fullHref = parsed.href;
  const explicitTitle = (customTitle || '').trim();
  const shareTitle = extractShareTitle(trimmed);

  // 1. NetEase Cloud Music (163.com)
  if (hostname === '163.com' || hostname.endsWith('.163.com')) {
    // Combine pathname + search + hash so both desktop (#/playlist?id=...) and mobile (/m/song?id=...) match
    const combined = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const typeMatch = combined.match(/\/(playlist|album|song|program|dj)(?:\b|\/|\?)/i);
    const idMatch = combined.match(/[?&]id=(\d+)/i);

    if (typeMatch && idMatch) {
      const kind = typeMatch[1].toLowerCase();
      const id = idMatch[1];

      let outchainType = '0';
      let height = '430';
      let appUrl = rawUrl;
      let fallbackTitle = `网易云音乐 #${id}`;

      if (kind === 'playlist') {
        outchainType = '0';
        height = '430';
        appUrl = `orpheus://playlist/${id}`;
        fallbackTitle = `网易云歌单 #${id}`;
      } else if (kind === 'album') {
        outchainType = '1';
        height = '430';
        appUrl = `orpheus://album/${id}`;
        fallbackTitle = `网易云专辑 #${id}`;
      } else if (kind === 'song') {
        outchainType = '2';
        height = '66';
        appUrl = `orpheus://song/${id}`;
        fallbackTitle = `网易云单曲 #${id}`;
      } else {
        outchainType = '3';
        height = '66';
        appUrl = rawUrl;
        fallbackTitle = `网易云播客 #${id}`;
      }

      return {
        id: makeSourceId('netease', `${kind}_${id}`, `${kind}:${id}`),
        title: explicitTitle || shareTitle || fallbackTitle,
        platform: 'netease',
        rawUrl,
        embedUrl: `https://music.163.com/outchain/player?type=${outchainType}&id=${id}&auto=1&height=${height}`,
        appUrl,
      };
    }

    return {
      id: makeSourceId('netease', hostWithPort + parsed.pathname + parsed.search, fullHref),
      title: explicitTitle || shareTitle || '网易云音乐链接',
      platform: 'netease',
      rawUrl,
      appUrl: rawUrl,
      note: '未识别到数字 ID，已保留原链接，可点击直接打开网易云音乐',
    };
  }

  // 2. QQ Music (y.qq.com / i.y.qq.com / c6.y.qq.com / qq.com music links)
  if (hostname === 'y.qq.com' || hostname.endsWith('.y.qq.com')) {
    const playlistMatch = parsed.pathname.match(/\/playlist\/(\d+)/i);
    const songMatch = parsed.pathname.match(/\/songDetail\/([A-Za-z0-9]+)/i);
    const albumMatch = parsed.pathname.match(/\/albumDetail\/([A-Za-z0-9]+)/i);
    const taogeId =
      parsed.pathname.toLowerCase().includes('taoge') ? parsed.searchParams.get('id') : null;
    const shortKey = parsed.searchParams.get('__');

    let key = hostWithPort + parsed.pathname + parsed.search;
    let hashSeed = fullHref;
    let fallbackTitle = 'QQ音乐 VIP';

    if (playlistMatch) {
      key = `playlist_${playlistMatch[1]}`;
      hashSeed = key;
      fallbackTitle = `QQ音乐歌单 #${playlistMatch[1]}`;
    } else if (taogeId) {
      key = `taoge_${taogeId}`;
      hashSeed = key;
      fallbackTitle = `QQ音乐歌单 #${taogeId}`;
    } else if (songMatch) {
      key = `song_${songMatch[1]}`;
      hashSeed = key;
      fallbackTitle = `QQ音乐单曲 ${songMatch[1]}`;
    } else if (albumMatch) {
      key = `album_${albumMatch[1]}`;
      hashSeed = key;
      fallbackTitle = `QQ音乐专辑 ${albumMatch[1]}`;
    } else if (shortKey) {
      key = `short_${shortKey}`;
      hashSeed = key;
      fallbackTitle = 'QQ音乐分享';
    }

    return {
      id: makeSourceId('qq', key, hashSeed),
      title: explicitTitle || shareTitle || fallbackTitle,
      platform: 'qq',
      rawUrl,
      appUrl: rawUrl,
      note: QQ_HONEST_NOTE,
    };
  }

  // 3. Spotify (open.spotify.com)
  if (hostname === 'open.spotify.com' || hostname.endsWith('.spotify.com')) {
    const m = parsed.pathname.match(/\/(playlist|album|track|episode|show)\/([A-Za-z0-9]+)/i);
    if (m) {
      const kind = m[1].toLowerCase();
      const spotId = m[2];
      return {
        id: makeSourceId('spotify', `${kind}_${spotId}`, `${kind}:${spotId}`),
        title: explicitTitle || shareTitle || `Spotify ${kind}`,
        platform: 'spotify',
        rawUrl,
        embedUrl: `https://open.spotify.com/embed/${kind}/${spotId}`,
        appUrl: `spotify:${kind}:${spotId}`,
      };
    }
  }

  // 4. Apple Music (music.apple.com)
  if (hostname === 'music.apple.com') {
    const embedUrl = `https://embed.music.apple.com${parsed.pathname}${parsed.search}`;
    const trackParam = parsed.searchParams.get('i');
    const appleKey = trackParam ? `${parsed.pathname}_i_${trackParam}` : parsed.pathname;
    return {
      id: makeSourceId('apple', appleKey, fullHref),
      title: explicitTitle || shareTitle || 'Apple Music',
      platform: 'apple',
      rawUrl,
      embedUrl,
      appUrl: rawUrl,
    };
  }

  // 5. Direct Audio Stream / MP3 / AAC / M3U8
  const lastSeg = parsed.pathname.split('/').filter(Boolean).pop() || hostWithPort;
  let decodedSeg = lastSeg;
  try {
    decodedSeg = decodeURIComponent(lastSeg);
  } catch {
    decodedSeg = lastSeg;
  }
  return {
    id: makeSourceId('stream', hostWithPort + parsed.pathname, fullHref),
    title: explicitTitle || shareTitle || decodedSeg,
    platform: 'stream',
    rawUrl,
    streamUrl: rawUrl,
  };
}

// ---------------------------------------------------------------------------
// Native MediaSession Lock-Screen Controls
// ---------------------------------------------------------------------------

export function clearMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !navigator.mediaSession) {
    return;
  }
  const ms = navigator.mediaSession;
  try {
    ms.playbackState = 'none';
  } catch {
    // ignore
  }
  try {
    ms.metadata = null;
  } catch {
    // ignore
  }
  const actions: MediaSessionAction[] = ['play', 'pause', 'nexttrack', 'previoustrack'];
  for (const act of actions) {
    try {
      ms.setActionHandler(act, null);
    } catch {
      // ignore
    }
  }
}

export function updateMediaSession(opts: MediaSessionOptions): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !navigator.mediaSession) {
    return;
  }

  const ms = navigator.mediaSession;
  try {
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: opts.title,
        artist: opts.artist || 'VICE FM',
        album: opts.album || 'LIFE HUD // VICE RADIO',
      });
    }
    if (opts.playbackState) {
      ms.playbackState = opts.playbackState;
    }
  } catch {
    // ignore unsupported metadata fields
  }

  const bind = (action: MediaSessionAction, handler?: () => void) => {
    try {
      ms.setActionHandler(action, handler ?? null);
    } catch {
      // ignore unsupported action
    }
  };

  bind('play', opts.onPlay);
  bind('pause', opts.onPause);
  bind('nexttrack', opts.onNext);
  bind('previoustrack', opts.onPrev);
}
