import {
  BANK_LABELS,
  PADS_PER_BANK,
  type BankIndex,
  type PadState,
} from "../lib/types";

interface Props {
  currentBank: BankIndex;
  onSelect: (bank: BankIndex) => void;
  pads: (PadState | null)[]; // full 128
}

export default function BankSelector({ currentBank, onSelect, pads }: Props) {
  return (
    <div className="bank-selector" role="tablist" aria-label="Pad bank">
      {BANK_LABELS.map((label, i) => {
        const bank = i as BankIndex;
        const startIdx = bank * PADS_PER_BANK;
        const populated = pads
          .slice(startIdx, startIdx + PADS_PER_BANK)
          .some((p) => p?.sample);
        return (
          <button
            key={label}
            role="tab"
            type="button"
            aria-selected={bank === currentBank}
            className={`bank-btn ${bank === currentBank ? "active" : ""} ${populated ? "populated" : ""}`}
            onClick={() => onSelect(bank)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
