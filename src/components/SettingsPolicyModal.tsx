import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  MapPin,
  Save,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  MemberSession,
  updateFirebaseUserProfile,
  updateMemberProfile,
} from '../services/authService';
import { ToastKind, UserWallet } from '../types/game';

interface SettingsPolicyModalProps {
  isOpen: boolean;
  initialTab?: 'profile' | 'policy';
  policyOnly?: boolean;
  uid?: string | null;
  memberSession?: MemberSession | null;
  wallet?: UserWallet | null;
  onMemberSessionUpdate?: (session: MemberSession) => void;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function SettingsPolicyModal({
  isOpen,
  initialTab = 'profile',
  policyOnly = false,
  uid = null,
  memberSession = null,
  wallet = null,
  onMemberSessionUpdate,
  onClose,
  onToast,
}: SettingsPolicyModalProps) {
  const [tab, setTab] = useState<'profile' | 'policy'>(
    policyOnly ? 'policy' : initialTab
  );
  const [displayName, setDisplayName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(policyOnly ? 'policy' : initialTab);
    setDisplayName(
      memberSession?.displayName || wallet?.displayName || ''
    );
    setAddress(memberSession?.address ?? wallet?.address ?? '');
    setCity(memberSession?.city ?? wallet?.city ?? '');
    setPincode(memberSession?.pincode ?? wallet?.pincode ?? '');
  }, [isOpen, initialTab, policyOnly, memberSession, wallet]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      onToast('warning', 'Name required', 'Enter at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      if (memberSession && onMemberSessionUpdate) {
        const updated = await updateMemberProfile({
          token: memberSession.token,
          displayName: cleanName,
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        });
        onMemberSessionUpdate(updated);
      } else if (uid) {
        await updateFirebaseUserProfile(uid, {
          displayName: cleanName,
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        });
      }
      onToast('success', 'Settings Saved', 'Your name & address have been updated.');
      onClose();
    } catch (err) {
      onToast(
        'error',
        'Could not save settings',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  {tab === 'profile' ? (
                    <UserIcon className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <FileText className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold truncate">
                    {policyOnly ? 'Terms & Privacy Policy' : 'Settings & Policy'}
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    {memberSession
                      ? `User ID: ${memberSession.userId10}`
                      : 'ArkingWin Account & Platform Rules'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            {!policyOnly && (
              <div className="grid grid-cols-2 gap-1 p-1.5 bg-slate-100 border-b border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    tab === 'profile'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Name &amp; Address</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('policy')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    tab === 'policy'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Terms &amp; Policy</span>
                </button>
              </div>
            )}

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {tab === 'profile' && !policyOnly ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Account ID</span>
                    <span className="font-mono font-bold text-slate-900">
                      {memberSession?.userId10 || uid || 'Active User'}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Full Name (Apna Naam) *
                    </label>
                    <input
                      id="settings-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-address"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Full Address (Pura Pata)
                    </label>
                    <textarea
                      id="settings-address"
                      rows={3}
                      maxLength={240}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House no., Street, Locality, Landmark"
                      className="w-full p-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="settings-city"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        City
                      </label>
                      <input
                        id="settings-city"
                        type="text"
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City / District"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-pincode"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Pincode
                      </label>
                      <input
                        id="settings-pincode"
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        value={pincode}
                        onChange={(e) =>
                          setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                        }
                        placeholder="6-digit PIN"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Name & Address'}</span>
                  </button>
                </form>
              ) : (
                <div className="space-y-4 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <p className="text-emerald-950 font-medium">
                      ArkingWin operates transparent 60-second Parity rounds with
                      atomic wallet accounting and verified payment gateways.
                    </p>
                  </div>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Terms &amp; Conditions
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        Users must be <strong>18 years or older</strong> to
                        create an account and participate in Parity rounds.
                      </li>
                      <li>
                        Each 10-digit User ID and 10-character CAPITAL password
                        is personal and non-transferable. Keep your credentials
                        safely copied.
                      </li>
                      <li>
                        Every Parity round runs for 60 seconds; betting closes
                        automatically during the final 5 seconds before
                        settlement.
                      </li>
                      <li>
                        A standard 2% platform service fee applies on placed
                        contracts; payouts are credited immediately after period
                        settlement.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Wallet, Deposit &amp; Withdrawal Policy
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        All new accounts start with <strong>₹0.00</strong>{' '}
                        balance. Funds are credited only after verified UPI or
                        Cashfree deposit completion.
                      </li>
                      <li>
                        Minimum deposit is ₹100 and minimum withdrawal is ₹100.
                        Ensure your UPI ID and profile details are accurate
                        before requesting a payout.
                      </li>
                      <li>
                        Fraudulent UTR submissions or duplicate claims may lead
                        to rejection or account suspension.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      3. Privacy &amp; Security Policy
                    </h3>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>
                        Passwords are salted and hashed with cryptographic{' '}
                        <code>scrypt</code> before storage; plaintext passwords
                        are never saved on our servers.
                      </li>
                      <li>
                        Your profile name, email, and address are used solely for
                        account identification, support, and payout verification,
                        and are never sold to third parties.
                      </li>
                    </ul>
                  </section>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
