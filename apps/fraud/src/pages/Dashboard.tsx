import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, Search, Filter, Loader2 } from 'lucide-react';
import RiskMeter from '../components/RiskMeter';
import DataTable from '../components/DataTable';
import CsvUploader from '../components/CsvUploader';
import { Transaction, analyseCsv, formatMoney, sampleCsv, SAMPLE_NAME } from '../lib/analyse';

const STEPS = ['Reading rows', 'Checking vendors and amounts', 'Looking for duplicate payments'];

export default function Dashboard() {
  const [timeFilter, setTimeFilter] = useState('90d');
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [transactions, setTransactions] = useState<Transaction[]>(() => analyseCsv(sampleCsv()));
  const [fileName, setFileName] = useState(SAMPLE_NAME);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [decided, setDecided] = useState<Record<string, string>>({});
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Parse first so a bad file fails at once, then show the analysing steps.
  const analyse = useCallback((name: string, text: string) => {
    let rows: Transaction[];
    try {
      rows = analyseCsv(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid CSV format');
      return;
    }
    timers.current.forEach(clearTimeout);
    setError(null);
    setStep(0);
    timers.current = STEPS.map((_, i) => window.setTimeout(() => {
      if (i < STEPS.length - 1) { setStep(i + 1); return; }
      setTransactions(rows);
      setFileName(name);
      setSearchQuery('');
      setRiskFilter('all');
      setTimeFilter('all');
      setDecided({});
      setOpen(null);
      setStep(null);
    }, (i + 1) * 600));
  }, []);

  const handleFile = useCallback((file: File) => {
    file.text().then(text => analyse(file.name, text), () => setError('Error reading CSV file'));
  }, [analyse]);

  const since = timeFilter === 'all' ? 0 : Date.now() - parseInt(timeFilter, 10) * 86400000;
  const inRange = transactions.filter(tx => !since || !(Date.parse(tx.date) < since));
  const alerts = inRange
    .filter(tx => tx.riskLevel !== 'low' && !decided[tx.id])
    .sort((x, y) => (x.riskLevel === y.riskLevel ? y.amount - x.amount : x.riskLevel === 'high' ? -1 : 1));
  const highCount = alerts.filter(tx => tx.riskLevel === 'high').length;

  const filteredTransactions = inRange.filter(tx => {
    const matchesSearch = tx.vendor.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.amount.toString().includes(searchQuery);
    const matchesRisk = riskFilter === 'all' || tx.riskLevel === riskFilter;
    return matchesSearch && matchesRisk;
  });

  return (
    <div className="min-h-screen bg-cyber-dark text-gray-100">

      <main className="container mx-auto p-4 sm:p-6 space-y-8">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-4">
          <div>
            <h1 className="text-3xl font-bold text-cyber-primary mb-2">
              Financial Dashboard
              <AlertTriangle className="inline ml-2 w-6 h-6" />
            </h1>
            {step === null ? (
              <p className="text-sm text-gray-400">Analysed file: {fileName} ({transactions.length} rows)</p>
            ) : (
              <p className="text-sm text-cyber-primary flex items-center gap-2" role="status">
                <Loader2 className="w-4 h-4 animate-spin" /> Analysing: {STEPS[step]} ({step + 1} of {STEPS.length})
              </p>
            )}
          </div>
          <CsvUploader
            onFile={handleFile}
            onSample={() => analyse(SAMPLE_NAME, sampleCsv())}
            onReject={setError}
            error={error}
            busy={step !== null}
          />
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatCard 
            title="Total Transactions" 
            value={inRange.length.toString()}
            status="neutral"
          />
          <StatCard 
            title="High Risk Alerts" 
            value={highCount.toString()}
            status={highCount ? 'critical' : 'neutral'}
          />
          <StatCard 
            title="Risk Score" 
            value={`${calculateAverageRisk(inRange)}%`} 
            status="neutral"
          />
        </div>

        {/* Filters Section */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-cyber-dark-secondary p-4 rounded-lg">
            <label className="block text-sm text-cyber-primary mb-2">
              <Filter className="inline mr-2" />
              Time Range
            </label>
            <select 
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="w-full bg-cyber-dark border border-cyber-primary/20 rounded-lg p-2"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="all">All time</option>
            </select>
          </div>

          <div className="bg-cyber-dark-secondary p-4 rounded-lg">
            <label className="block text-sm text-cyber-primary mb-2">
              <Search className="inline mr-2" />
              Search
            </label>
            <input
              type="text"
              placeholder="Search transactions..."
              className="w-full bg-cyber-dark border border-cyber-primary/20 rounded-lg p-2"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="bg-cyber-dark-secondary p-4 rounded-lg">
            <label className="block text-sm text-cyber-primary mb-2">
              Risk Level
            </label>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="w-full bg-cyber-dark border border-cyber-primary/20 rounded-lg p-2"
            >
              <option value="all">All Risks</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          
        </div>

        {/* Combined Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Risk & Alerts Section */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-cyber-dark/80 backdrop-blur-lg p-6 rounded-xl border border-cyber-primary/20">
              <SectionHeader
                icon={<Activity className="w-5 h-5" />}
                title="Risk Overview"
                subtitle={step === null ? 'Up to date' : 'Scanning'}
              />
              <div className="flex justify-center">
                <RiskMeter score={calculateAverageRisk(inRange)} />
              </div>
            </div>

            <div className="bg-cyber-dark/80 backdrop-blur-lg p-6 rounded-xl border border-cyber-primary/20">
              <SectionHeader
                icon={<AlertTriangle className="w-5 h-5" />}
                title="Active Alerts"
                subtitle={`${alerts.length} to review`}
                status="critical"
              />
              <div className="space-y-4">
                {alerts.map((tx) => (
                  <AlertCard
                    key={tx.id}
                    tx={tx}
                    open={open === tx.id}
                    onToggle={() => setOpen(open === tx.id ? null : tx.id)}
                    onDecide={(decision) => setDecided({ ...decided, [tx.id]: decision })}
                  />
                ))}
                {!alerts.length && <p className="text-sm text-gray-400">Nothing left to review.</p>}
                {Object.keys(decided).length > 0 && (
                  <button onClick={() => setDecided({})} className="text-sm text-cyber-primary underline">
                    Undo {Object.keys(decided).length} reviewed
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Transaction Analysis Section */}
          <div className="lg:col-span-2 bg-cyber-dark/80 backdrop-blur-lg p-6 rounded-xl border border-cyber-primary/20">
            <SectionHeader
              icon={<Search className="w-5 h-5" />}
              title="Transaction Analysis"
              subtitle={`Showing ${filteredTransactions.length} transactions`}
            />
            <DataTable transactions={filteredTransactions} />
          </div>
        </div>
      </main>
    </div>
  );
}

// Helper functions
const calculateAverageRisk = (transactions: Transaction[]) => {
  const riskValues = {
    low: 20,
    medium: 50,
    high: 80
  };
  const total = transactions.reduce((acc, tx) => acc + riskValues[tx.riskLevel], 0);
  return Math.round(total / transactions.length) || 0;
};

// Reusable Components
const StatCard = ({ title, value, trend, status }: {
  title: string;
  value: string;
  trend?: string;
  status?: 'positive' | 'critical' | 'neutral';
}) => (
  <div className="bg-gray-900/50 p-6 rounded-xl border border-cyber-primary/20 hover:border-cyber-primary/40 transition-colors">
    <h3 className="text-gray-400 text-sm mb-2">{title}</h3>
    <div className="flex items-center justify-between">
      <div className="text-3xl font-bold text-cyber-primary">{value}</div>
      {status === 'critical' ? (
        <span className="text-cyber-alert text-sm">Requires Action</span>
      ) : status === 'positive' ? (
        <span className="text-green-400 text-sm">{trend}</span>
      ) : (
        <span className="text-gray-400 text-sm">{trend}</span>
      )}
    </div>
  </div>
);

const SectionHeader = ({ icon, title, subtitle, status }: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  status?: 'critical';
}) => (
  <div className={`mb-6 ${status === 'critical' ? 'text-cyber-alert' : 'text-cyber-primary'}`}>
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      {subtitle && <span className="text-sm text-gray-400">{subtitle}</span>}
    </div>
  </div>
);

const AlertCard = ({ tx, open, onToggle, onDecide }: {
  tx: Transaction;
  open: boolean;
  onToggle: () => void;
  onDecide: (decision: 'verified' | 'blocked') => void;
}) => (
  <div className="p-4 bg-gray-900/50 rounded-lg border border-cyber-alert/20 hover:border-cyber-alert/40 transition-colors">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-cyber-alert font-medium">{tx.vendor}</h3>
        <p className="text-sm text-gray-400 mt-1">{formatMoney(tx.amount)} on {tx.date}</p>
      </div>
      <span className="px-3 py-1 bg-cyber-alert/10 text-cyber-alert text-sm rounded-full shrink-0">
        {tx.riskLevel === 'high' ? 'Critical' : 'Warning'}
      </span>
    </div>
    <button onClick={onToggle} aria-expanded={open} className="mt-3 px-4 py-2 bg-cyber-alert/20 text-cyber-alert rounded-lg hover:bg-cyber-alert/30 transition-colors">
      {open ? 'Close' : 'Investigate'}
    </button>
    {open && (
      <div className="mt-3 text-sm space-y-2">
        <p className="text-gray-400">Why it was flagged</p>
        <ul className="list-disc pl-5">
          {tx.reasons.map(reason => <li key={reason}>{reason}</li>)}
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <button onClick={() => onDecide('verified')} className="px-3 py-1.5 rounded-lg bg-cyber-primary/20 text-cyber-primary">Mark as verified</button>
          <button onClick={() => onDecide('blocked')} className="px-3 py-1.5 rounded-lg bg-cyber-alert/20 text-cyber-alert">Block payment</button>
        </div>
      </div>
    )}
  </div>
);
