'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatKobo, WALLET_CATEGORIES, BENEFICIARY_CATEGORIES } from '@paysplit/shared';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens, BeneficiarySummary, WalletSummary } from '@/lib/api';

type Tab = 'wallet' | 'beneficiary';

export function WalletHub() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [tab, setTab] = useState<Tab>('wallet');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });
  const beneficiaries = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: () => api.beneficiaries(accessToken),
    enabled: accessToken !== '',
  });
  const banks = useQuery({ queryKey: ['banks'], queryFn: () => api.banks() });

  const [walletName, setWalletName] = useState('');
  const [walletCategory, setWalletCategory] = useState<string>('savings');
  const [walletTarget, setWalletTarget] = useState('');

  const createWallet = useMutation({
    mutationFn: () =>
      api.createWallet(accessToken, {
        name: walletName,
        category: walletCategory,
        ...(walletTarget ? { targetKobo: Math.round(Number(walletTarget) * 100) } : {}),
      }),
    onSuccess: async () => {
      setWalletName('');
      setWalletTarget('');
      setMessage('Wallet created');
      await queryClient.invalidateQueries({ queryKey: ['wallets'] });
    },
    onError: (error) => setMessage(error.message),
  });
  const deleteWallet = useMutation({
    mutationFn: (id: string) => api.deleteWallet(accessToken, id),
    onSuccess: async () => {
      setMessage('Wallet deleted');
      await queryClient.invalidateQueries({ queryKey: ['wallets'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryCategory, setBeneficiaryCategory] = useState<string>('family');
  const [beneficiaryBank, setBeneficiaryBank] = useState('');
  const [beneficiaryAccount, setBeneficiaryAccount] = useState('');

  const createBeneficiary = useMutation({
    mutationFn: () =>
      api.createBeneficiary(accessToken, {
        name: beneficiaryName,
        category: beneficiaryCategory,
        bankCode: beneficiaryBank,
        accountNumber: beneficiaryAccount,
      }),
    onSuccess: async () => {
      setBeneficiaryName('');
      setBeneficiaryAccount('');
      setMessage('Beneficiary saved');
      await queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
    },
    onError: (error) => setMessage(error.message),
  });
  const deleteBeneficiary = useMutation({
    mutationFn: (id: string) => api.deleteBeneficiary(accessToken, id),
    onSuccess: async () => {
      setMessage('Beneficiary removed');
      await queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const walletList: WalletSummary[] = wallets.data?.data ?? [];
  const beneficiaryList: BeneficiarySummary[] = beneficiaries.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">My Wallet</h1>
        <div className="flex items-center gap-[10px] rounded-[20px] bg-white p-[7px] shadow-sm">
          <button
            type="button"
            onClick={() => setTab('wallet')}
            className={`rounded-[12px] px-[32px] py-[10px] text-[16px] font-medium ${
              tab === 'wallet' ? 'bg-[#33a7f5] text-[#f8f8f8]' : 'text-[#333]'
            }`}
          >
            Wallet
          </button>
          <button
            type="button"
            onClick={() => setTab('beneficiary')}
            className={`rounded-[12px] px-[32px] py-[10px] text-[16px] font-medium ${
              tab === 'beneficiary' ? 'bg-[#33a7f5] text-[#f8f8f8]' : 'text-[#333]'
            }`}
          >
            Beneficiary
          </button>
        </div>
      </div>

      {message ? <p className="text-sm text-[#475467]">{message}</p> : null}

      {tab === 'wallet' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="space-y-3">
            {walletList.length === 0 ? (
              <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-10 text-center">
                <p className="text-[16px] text-[#171918]">No wallet yet</p>
                <p className="text-[14px] text-[#555653]">
                  You have no wallet to display yet. Create a wallet
                </p>
              </div>
            ) : (
              walletList.map((wallet) => (
                <div
                  key={wallet.id}
                  className="rounded-[20px] border border-white bg-gradient-to-b from-[#eaffed] to-transparent p-[12px] shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-[6px]">
                      <span className="flex size-[32px] items-center justify-center rounded-[4.8px] bg-[#0f9523] text-white">
                        ₦
                      </span>
                      <div>
                        <p className="text-[14px] font-medium text-black">{wallet.name}</p>
                        <p className="text-[12px] capitalize text-[#555653]">{wallet.category}</p>
                      </div>
                    </div>
                    <p className="text-[18px] text-[#171918]">{formatKobo(wallet.balanceKobo)}</p>
                  </div>

                  {wallet.targetKobo !== null && wallet.targetProgressBps !== null ? (
                    <div className="mt-4 space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="text-[#696969]">
                          Target: {formatKobo(wallet.targetKobo)}
                        </span>
                        <span className="font-semibold text-black">
                          {Math.floor(wallet.targetProgressBps / 100)}%
                        </span>
                      </div>
                      <div className="h-[8px] w-full rounded-[6px] bg-[#ececec]">
                        <div
                          className="h-[8px] rounded-[6px] bg-[#121212]"
                          style={{ width: `${Math.min(wallet.targetProgressBps / 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-3 flex items-center justify-between border-t border-[#e4e4e4] pt-2 text-[12px]">
                    <span className="text-[#727272]">
                      Created: {new Date(wallet.createdAt).toLocaleDateString('en-NG')}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteWallet.mutate(wallet.id)}
                      className="font-medium text-[#121212] hover:text-red-600"
                    >
                      Delete wallet
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 rounded-[20px] border border-[#e4e4e4] bg-white p-4">
            <p className="text-[16px] font-medium">Create a wallet</p>
            <Input
              aria-label="Wallet name"
              placeholder="Wallet name"
              value={walletName}
              onChange={(event) => setWalletName(event.target.value)}
            />
            <select
              aria-label="Wallet category"
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm capitalize"
              value={walletCategory}
              onChange={(event) => setWalletCategory(event.target.value)}
            >
              {WALLET_CATEGORIES.map((category) => (
                <option key={category} value={category} className="capitalize">
                  {category}
                </option>
              ))}
            </select>
            <Input
              aria-label="Target amount"
              inputMode="decimal"
              placeholder="Target amount (NGN, optional)"
              value={walletTarget}
              onChange={(event) => setWalletTarget(event.target.value)}
            />
            <Button
              className="w-full"
              onClick={() => createWallet.mutate()}
              disabled={createWallet.isPending || walletName.trim().length === 0}
            >
              Create wallet
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="space-y-3">
            {beneficiaryList.length === 0 ? (
              <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-10 text-center">
                <p className="text-[16px] text-[#171918]">No Saved Beneficiary Yet</p>
                <p className="text-[14px] text-[#555653]">
                  Add a beneficiary to send part of your salary to them.
                </p>
              </div>
            ) : (
              beneficiaryList.map((beneficiary) => (
                <div
                  key={beneficiary.id}
                  className="flex items-center justify-between rounded-[20px] border border-[#e4e4e4] bg-white p-[12px] shadow-sm"
                >
                  <div>
                    <p className="text-[14px] font-medium text-black">{beneficiary.name}</p>
                    <p className="text-[12px] capitalize text-[#555653]">
                      {beneficiary.category} · {beneficiary.accountName} ·{' '}
                      {beneficiary.maskedAccountNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBeneficiary.mutate(beneficiary.id)}
                    className="text-[12px] font-medium text-[#121212] hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 rounded-[20px] border border-[#e4e4e4] bg-white p-4">
            <p className="text-[16px] font-medium">Add a beneficiary</p>
            <Input
              aria-label="Beneficiary name"
              placeholder="Beneficiary name"
              value={beneficiaryName}
              onChange={(event) => setBeneficiaryName(event.target.value)}
            />
            <select
              aria-label="Beneficiary category"
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm capitalize"
              value={beneficiaryCategory}
              onChange={(event) => setBeneficiaryCategory(event.target.value)}
            >
              {BENEFICIARY_CATEGORIES.map((category) => (
                <option key={category} value={category} className="capitalize">
                  {category}
                </option>
              ))}
            </select>
            <select
              aria-label="Beneficiary bank"
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={beneficiaryBank}
              onChange={(event) => setBeneficiaryBank(event.target.value)}
            >
              <option value="">Select bank</option>
              {(banks.data?.data ?? []).map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
            <Input
              aria-label="Beneficiary account number"
              placeholder="Account number (10 digits)"
              value={beneficiaryAccount}
              onChange={(event) => setBeneficiaryAccount(event.target.value)}
            />
            <Button
              className="w-full"
              onClick={() => createBeneficiary.mutate()}
              disabled={
                createBeneficiary.isPending ||
                beneficiaryName.trim().length === 0 ||
                beneficiaryBank === '' ||
                beneficiaryAccount.length !== 10
              }
            >
              Save beneficiary
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
