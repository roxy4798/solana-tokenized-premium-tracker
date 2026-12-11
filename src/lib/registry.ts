// Asset registry — VERIFIED live against the CoinGecko API on 2026-12-10.
// Each entry was checked: /coins/markets?category=tokenized-stock (price exists)
// + /coins/{id} platforms.solana (mint address exists on Solana).
// These are identifiers only — every price is fetched live at runtime, never
// stored here. Add/remove entries here; the app fetches the rest live.
export interface TrackedAsset {
  /** CoinGecko coin id, e.g. "apple-xstock" */
  coinId: string;
  /** CoinGecko RWA id for /rwas/{id} metadata, when it exists */
  rwaId?: string;
  symbol: string;
  name: string;
  issuer: 'xStocks' | 'Ondo';
  /** Solana SPL mint address of the tokenized asset */
  solanaAddress: string;
  image: string;
}

export const TRACKED_ASSETS: TrackedAsset[] = [
  {
    coinId: 'apple-xstock',
    rwaId: 'apple',
    symbol: 'AAPLX',
    name: 'Apple xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    image:
      'https://coin-images.coingecko.com/coins/images/55586/large/Ticker_AAPL__Company_Name_Apple_Inc.__size_200x200_2x.png?1746807196',
  },
  {
    coinId: 'nvidia-xstock',
    rwaId: 'nvidia',
    symbol: 'NVDAX',
    name: 'NVIDIA xStock',
    issuer: 'xStocks',
    solanaAddress: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    image:
      'https://coin-images.coingecko.com/coins/images/55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704',
  },
  {
    coinId: 'tesla-xstock',
    rwaId: 'tesla',
    symbol: 'TSLAX',
    name: 'Tesla xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    image:
      'https://coin-images.coingecko.com/coins/images/55638/large/Ticker_TSLA__Company_Name_Tesla_Inc.__size_200x200_2x.png?1746863299',
  },
  {
    coinId: 'alphabet-xstock',
    symbol: 'GOOGLX',
    name: 'Alphabet xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
    image:
      'https://coin-images.coingecko.com/coins/images/55610/large/Ticker_GOOG__Company_Name_Alphabet_Inc.__size_200x200_2x.png?1746858803',
  },
  {
    coinId: 'microstrategy-xstock',
    symbol: 'MSTRX',
    name: 'MicroStrategy xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ',
    image:
      'https://coin-images.coingecko.com/coins/images/55631/large/Ticker_MSTR__Company_Name_MicroStrategy__size_200x200_2x.png?1746862528',
  },
  {
    coinId: 'circle-xstock',
    symbol: 'CRCLX',
    name: 'Circle xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1',
    image:
      'https://coin-images.coingecko.com/coins/images/66918/large/CRCLx.png?1751052233',
  },
  {
    coinId: 'spacex-xstocks',
    symbol: 'SPCXX',
    name: 'SpaceX xStock',
    issuer: 'xStocks',
    solanaAddress: 'Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8',
    image:
      'https://coin-images.coingecko.com/coins/images/102173688/large/SPCXx.png?1780961372',
  },
  {
    coinId: 'anthropic-xstock',
    symbol: 'ANTX',
    name: 'Anthropic xStock',
    issuer: 'xStocks',
    solanaAddress: 'XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL',
    image:
      'https://coin-images.coingecko.com/coins/images/102180104/large/ANTx.png?1793861573',
  },
  {
    coinId: 'intel-xstock',
    symbol: 'INTCX',
    name: 'Intel xStock',
    issuer: 'xStocks',
    solanaAddress: 'XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM',
    image:
      'https://coin-images.coingecko.com/coins/images/55615/large/Ticker_INTC__Company_Name_Intel_Corp__size_200x200_2x.png?1746858925',
  },
  {
    coinId: 'strategy-pp-variable-xstock',
    symbol: 'STRCX',
    name: 'Strategy PP Variable xStock',
    issuer: 'xStocks',
    solanaAddress: 'Xs78JED6PFZxWc2wCEPspZW9kL3Se5J7L5TChKgsidH',
    image:
      'https://coin-images.coingecko.com/coins/images/71033/large/Ticker_STRCx__Company_Name_Strategy_PP_Variable__size_200x200.png?1765380234',
  },
  {
    coinId: 'nvidia-ondo-tokenized-stock',
    rwaId: 'nvidia',
    symbol: 'NVDAON',
    name: 'NVIDIA (Ondo)',
    issuer: 'Ondo',
    solanaAddress: 'gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo',
    image:
      'https://coin-images.coingecko.com/coins/images/68623/large/nvdaon_160x160.png?1756130268',
  },
  {
    coinId: 'tesla-ondo-tokenized-stock',
    rwaId: 'tesla',
    symbol: 'TSLAON',
    name: 'Tesla (Ondo)',
    issuer: 'Ondo',
    solanaAddress: 'KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo',
    image:
      'https://coin-images.coingecko.com/coins/images/68628/large/tslaon_160x160.png?1756130306',
  },
  {
    coinId: 'circle-internet-group-ondo-tokenized-stock',
    symbol: 'CRCLON',
    name: 'Circle (Ondo)',
    issuer: 'Ondo',
    solanaAddress: '6xHEyem9hmkGtVq6XGCiQUGpPsHBaoYuYdFNZa5ondo',
    image:
      'https://coin-images.coingecko.com/coins/images/68595/large/crclon_160x160.png?1756129889',
  },
  {
    coinId: 'micron-technology-ondo-tokenized-stock',
    symbol: 'MUON',
    name: 'Micron (Ondo)',
    issuer: 'Ondo',
    solanaAddress: 'Fz9edBpaURPPzpKVRR1A8PENYDEgHqwx5D5th28ondo',
    image:
      'https://coin-images.coingecko.com/coins/images/68574/large/muon_160x160.png?1756106401',
  },
  {
    coinId: 'strategy-stretch-preferred-ondo-tokenized',
    symbol: 'STRCON',
    name: 'Strategy Stretch Pref. (Ondo)',
    issuer: 'Ondo',
    solanaAddress: 'y6kSRF4i9tfMMjZziPHtQE1PeUS6bWEHTzZMFgXondo',
    image:
      'https://coin-images.coingecko.com/coins/images/102173053/large/stretch.png?1777525062',
  },
];

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
