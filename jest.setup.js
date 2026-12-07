/* Native modules have no implementation under Jest: in-memory stand-ins. */
jest.mock('@react-native-async-storage/async-storage', () => {
  const mem = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async k => (k in mem ? mem[k] : null)),
      setItem: jest.fn(async (k, v) => {
        mem[k] = v;
      }),
      removeItem: jest.fn(async k => {
        delete mem[k];
      }),
      clear: jest.fn(async () => Object.keys(mem).forEach(k => delete mem[k])),
    },
  };
});
