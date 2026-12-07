const fs = require('node:fs');
const path = require('node:path');
const core = require('ethers');
const url = process.env.CFO_LOCAL_EVM_RPC_URL;
if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new Error('Run through scripts/run-local-evm.mjs to create an isolated Anvil fixture.');
const provider = new core.JsonRpcProvider(url, 84532, { staticNetwork: true, cacheTimeout: -1, batchMaxCount: 1, pollingInterval: 10 });
const ethers = {
  ...core,
  provider,
  async getContractAt(name, address, signer) { const factory = await ethers.getContractFactory(name, signer); return factory.attach(address); },
  getSigners: () => provider.listAccounts(),
  async getContractFactory(name, signer) {
    const files = [];
    function collect(directory) { for (const item of fs.readdirSync(directory, { withFileTypes: true })) { const file = path.join(directory, item.name); if (item.isDirectory()) collect(file); else if (item.name === name + '.json') files.push(file); } }
    collect(path.join(__dirname, '../../artifacts/contracts'));
    if (files.length !== 1) throw new Error('Expected unique compiled contract: ' + name);
    const artifact = JSON.parse(fs.readFileSync(files[0], 'utf8'));
    return new core.ContractFactory(artifact.abi, artifact.bytecode, signer || (await ethers.getSigners())[0]);
  },
};
module.exports = { ethers, network: { provider: { send: (method, params = []) => provider.send(method, params), request: ({ method, params = [] }) => provider.send(method, params) } } };
