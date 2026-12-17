import { network } from 'hardhat'

const { viem } = await network.connect({ network: 'bnbTestnet' })
const [administrator] = await viem.getWalletClients()

if (!administrator) {
  throw new Error('BNB_TESTNET_PRIVATE_KEY did not provide an administrator wallet')
}

const confidentialToken = process.env.PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS
if (!confidentialToken) {
  throw new Error('PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS is required to deploy PrivatePayroll')
}

const payroll = await viem.deployContract('PrivatePayroll', [administrator.account.address, confidentialToken])
console.log(JSON.stringify({
  network: 'bnbTestnet',
  chainId: 97,
  administrator: administrator.account.address,
  confidentialToken,
  payroll: payroll.address,
}, null, 2))
