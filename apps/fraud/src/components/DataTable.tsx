import { Transaction, formatMoney } from '../lib/analyse';

export default function DataTable({ transactions }: { transactions: Transaction[] }) {
  return (
    <div className="rounded-lg overflow-x-auto border border-cyber-primary/20">
      <table className="w-full text-sm sm:text-base">
        <thead className="bg-gray-800">
          <tr>
            <th className="p-2 sm:p-4 text-left">Date</th>
            <th className="p-2 sm:p-4 text-left">Vendor</th>
            <th className="p-2 sm:p-4 text-left">Amount</th>
            <th className="p-2 sm:p-4 text-left">Risk</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => (
            <tr key={tx.id} className={`border-t border-cyber-primary/10 hover:bg-gray-800/50 align-top
              ${tx.riskLevel === 'high' ? 'text-cyber-alert' :
                 tx.riskLevel === 'medium' ? 'text-yellow-400' : 'text-green-400'}`}>
              <td className="p-2 sm:p-4 whitespace-nowrap">{tx.date}</td>
              <td className="p-2 sm:p-4">
                {tx.vendor}
                {tx.reasons.map(reason => <p key={reason} className="text-xs text-gray-400 mt-1">{reason}</p>)}
              </td>
              <td className="p-2 sm:p-4">{formatMoney(tx.amount)}</td>
              <td className="p-2 sm:p-4 uppercase">{tx.riskLevel}</td>
            </tr>
          ))}
          {!transactions.length && (
            <tr><td colSpan={4} className="p-4 text-center text-gray-400">No transactions match these filters.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
