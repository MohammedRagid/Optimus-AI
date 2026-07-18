'use client';

import Icon from '@/components/ui/AppIcon';

interface Chip {
  label: string;
  icon: string;
  prompt: string;
}

const chips: Chip[] = [
  {
    label: 'Recover my account',
    icon: 'LockClosedIcon',
    prompt: 'Help me recover my account for ',
  },
  {
    label: 'Track my order',
    icon: 'TruckIcon',
    prompt: 'Help me track my order for ',
  },
  {
    label: 'Technical support',
    icon: 'WrenchScrewdriverIcon',
    prompt: 'I need technical support with ',
  },
  {
    label: 'Company policies',
    icon: 'DocumentTextIcon',
    prompt: 'Tell me about the company policies for ',
  },
  {
    label: 'Request a refund',
    icon: 'ArrowUturnLeftIcon',
    prompt: 'Help me request a refund for ',
  },
];

interface SuggestionChipsProps {
  onSelect: (prompt: string) => void;
}

export default function SuggestionChips({ onSelect }: SuggestionChipsProps) {
  return (
    <div className="flex flex-wrap justify-center gap-2 md:gap-2.5">
      {chips.map((chip, index) => (
        <button
          key={chip.label}
          onClick={() => onSelect(chip.prompt)}
          className="glass-chip rounded-full flex items-center gap-1.5 px-3.5 py-1.5 md:px-4 md:py-2 text-primary font-sans text-xs md:text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          style={{ animationDelay: `${0.7 + index * 0.07}s` }}
          aria-label={`Suggestion: ${chip.label}`}
        >
          <Icon
            name={chip.icon as Parameters<typeof Icon>[0]['name']}
            size={13}
            variant="outline"
            className="text-primary opacity-70 flex-shrink-0"
          />
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
}