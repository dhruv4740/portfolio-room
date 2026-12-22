import { useCallback } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { Upload, AlertCircle, FileText } from 'lucide-react';

interface CsvUploaderProps {
  onFile: (file: File) => void;
  onSample: () => void;
  error: string | null;
  onReject: (message: string) => void;
  busy: boolean;
}

export default function CsvUploader({ onFile, onSample, error, onReject, busy }: CsvUploaderProps) {
  const onDrop = useCallback((accepted: File[], rejected: FileRejection[]) => {
    if (accepted[0]) onFile(accepted[0]);
    else if (rejected.length) onReject('Only one CSV file is allowed');
  }, [onFile, onReject]);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: { 'text/csv': ['.csv'] },
    multiple: false,
    noClick: true,
    disabled: busy,
  });

  return (
    <div className="space-y-2 w-full md:w-auto">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-4 flex flex-wrap items-center justify-center gap-3 transition-all
          ${isDragActive ? 'border-cyber-primary bg-cyber-primary/10' : 'border-cyber-primary/20'}
          ${error ? 'border-cyber-alert bg-cyber-alert/10' : ''}`}
      >
        <input {...getInputProps()} />
        <Upload className="w-5 h-5 text-cyber-primary" />
        <span className="text-sm text-cyber-primary">Drop a CSV here or</span>
        <button type="button" onClick={open} disabled={busy} className="px-4 py-2 bg-cyber-primary/20 text-cyber-primary rounded-lg hover:bg-cyber-primary/30 transition-colors disabled:opacity-50">
          Browse Files
        </button>
        <button type="button" onClick={onSample} disabled={busy} className="px-4 py-2 bg-cyber-primary text-cyber-dark font-semibold rounded-lg hover:bg-cyber-primary/90 transition-colors inline-flex items-center gap-2 disabled:opacity-50">
          <FileText className="w-4 h-4" /> Use sample file
        </button>
      </div>
      {error && (
        <div className="flex items-center gap-2 text-cyber-alert" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}
      <div className="text-sm text-cyber-primary/80">Columns: Transaction Date, Vendor, Amount</div>
    </div>
  );
}
