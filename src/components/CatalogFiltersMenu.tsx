import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, FilterIcon, RotateCcw, X } from './Icon';
import { Button } from './reui/watch-primitives';

export interface CatalogFilter<K extends string> {
  key: K;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  active?: boolean;
}

interface Props<K extends string> {
  filters: CatalogFilter<K>[];
  onChange: (key: K, value: string) => void;
  onReset: () => void;
  hasFilters?: boolean;
  className?: string;
}

export function CatalogFiltersMenu<K extends string>({ filters, onChange, onReset, hasFilters, className = '' }: Props<K>) {
  const [open, setOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<K | null>(null);
  const [expanded, setExpanded] = useState<K[]>([]);
  const sectionId = useId();
  const [mobile, setMobile] = useState(() => matchMedia('(width < 640px)').matches);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 420 });
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const active = (filter: CatalogFilter<K>) => filter.active ?? Boolean(filter.value);
  const count = filters.filter(active).length;
  const choices = filters.find((filter) => filter.key === activeFilter);
  const chip = 'min-h-11 min-w-0 max-w-full rounded-full border px-3 text-sm';
  // A smaller visible chip with a 44px touch height in the 8px row gap.
  const mobileChip = 'relative min-h-9 min-w-11 max-w-full rounded-full border px-2.5 text-[13px] before:absolute before:inset-x-0 before:-inset-y-1 before:content-[""]';

  useEffect(() => {
    const media = matchMedia('(width < 640px)');
    const change = () => setMobile(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useLayoutEffect(() => {
    if (!open || mobile) return;
    const measure = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(420, window.innerWidth - 16);
      const top = rect.bottom + 8;
      setPosition({ left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)), top, maxHeight: Math.max(100, Math.min(420, window.innerHeight - top - 8)) });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, mobile]);

  const closeChoices = () => {
    content.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
    setActiveFilter(null);
  };

  return <Dialog.Root open={open} modal={mobile} onOpenChange={(next) => {
    setOpen(next);
    if (!next) {
      setActiveFilter(null);
      setExpanded([]);
    }
  }}>
    <Dialog.Trigger asChild>
      <button ref={trigger} type="button" aria-label={count ? `Bộ lọc (${count} đang áp dụng)` : 'Bộ lọc'}
        className={`relative inline-flex size-12 shrink-0 items-center justify-center gap-2 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-14 sm:w-auto sm:px-4 ${open || count ? 'border-[var(--accent-bright)]/60 bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-white/12 bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white'} ${className}`}>
        <FilterIcon size={19} />
        <span aria-hidden className="hidden text-sm font-semibold sm:inline">Bộ lọc</span>
        {count > 0 && <span aria-hidden className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[var(--accent-bright)] px-1 text-xs font-bold leading-5 text-black sm:static">{count}</span>}
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      {mobile && <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/60" />}
      <Dialog.Content ref={content} data-catalog-filter-menu={mobile ? 'sheet' : 'popover'}
        style={mobile ? undefined : position}
        className={`fixed z-[101] flex flex-col overflow-hidden border border-white/15 bg-[var(--bg-elevated)] p-4 text-white shadow-2xl ${mobile
          ? 'inset-x-0 bottom-0 h-[82dvh] max-h-[720px] rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]'
          : 'w-[min(420px,calc(100vw-16px))] rounded-2xl'}`}>
        {mobile && <div aria-hidden className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-white/25" />}
        <div className="flex shrink-0 items-center justify-between gap-2">
          <Dialog.Title className="text-base font-bold">Bộ lọc</Dialog.Title>
          <Dialog.Close asChild><Button aria-label="Đóng bộ lọc" className="grid size-11 min-h-11 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"><X size={18} /></Button></Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">Chọn bộ lọc để áp dụng ngay vào kết quả.</Dialog.Description>
        {mobile ? <div data-filter-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 -mx-1">
          <div className="divide-y divide-white/10">
            {filters.map((filter) => {
              const isExpanded = expanded.includes(filter.key);
              const selected = filter.options.find((option) => option.value === filter.value);
              const id = `${sectionId}-${filter.key}`;
              return <section key={filter.key}>
                <button type="button" aria-label={filter.name} aria-expanded={isExpanded} aria-controls={id}
                  onClick={() => setExpanded((current) => current.includes(filter.key) ? current.filter((key) => key !== filter.key) : [...current, filter.key])}
                  className="flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">{filter.name}</span>
                    <span className={`block break-words text-xs ${active(filter) ? 'text-[var(--accent-bright)]' : 'text-white/60'}`}>{selected?.label ?? filter.name}</span>
                  </span>
                  <ChevronDown size={18} className={`shrink-0 text-white/65 transition-transform motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                <div id={id} inert={!isExpanded} role="group" aria-label={`Chọn ${filter.name.toLowerCase()}`}
                  className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.2,0,0.2,1)] motion-reduce:transition-none ${isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="min-h-0 overflow-hidden">
                    <div className="flex flex-wrap gap-2 pb-4 pt-1">
                      {filter.options.map((option) => <Button key={option.value} type="button" aria-pressed={option.value === filter.value}
                        onClick={() => onChange(filter.key, option.value)}
                        className={`${mobileChip} ${option.value === filter.value ? 'border-white bg-white text-black hover:bg-white/90' : 'border-white/12 text-white/80'}`}>
                        <span className="truncate">{option.label}</span>
                      </Button>)}
                    </div>
                  </div>
                </div>
              </section>;
            })}
          </div>
        </div> : <div className="min-h-0 overflow-y-auto overscroll-contain">
          <div role="group" aria-label="Bộ lọc phim" className="mt-2 flex flex-wrap items-center gap-2">
            {filters.map((filter) => {
              const selected = filter.options.find((option) => option.value === filter.value);
              return <Button key={filter.key} type="button" aria-label={active(filter) && selected ? `${filter.name}: ${selected.label}` : filter.name}
                aria-expanded={activeFilter === filter.key} onClick={() => setActiveFilter((v) => v === filter.key ? null : filter.key)}
                className={`${chip} ${active(filter) || activeFilter === filter.key ? 'border-white/35 bg-white/[0.13] text-white' : 'border-white/10 text-white/80'}`}>
                <span className="truncate">{active(filter) && selected ? selected.label : filter.name}</span>
              </Button>;
            })}
          </div>
          {choices && <div role="group" aria-label={`Chọn ${choices.name.toLowerCase()}`}
            className="mt-3 max-h-56 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-white/[0.045] p-2.5">
            <div className="flex flex-wrap gap-2">
              {choices.options.map((option) => <Button key={option.value} type="button" aria-pressed={option.value === choices.value}
                onClick={() => { onChange(choices.key, option.value); closeChoices(); }}
                className={`${chip} ${option.value === choices.value ? 'border-white bg-white text-black hover:bg-white/90' : 'border-white/12 text-white/80'}`}>
                <span className="truncate">{option.label}</span>
              </Button>)}
            </div>
          </div>}
        </div>}
        <footer className={`mt-3 flex shrink-0 ${mobile ? 'border-t border-white/10 pt-3' : ''} items-center justify-between gap-2`}>
          <Button type="button" disabled={!(hasFilters ?? count > 0)} className="min-h-11 gap-2 px-3 text-white/75" onClick={() => { onReset(); setActiveFilter(null); }}>
            <RotateCcw size={16} /> Đặt lại
          </Button>
          <Dialog.Close asChild><Button variant="default" className="min-h-11 rounded-full px-5">Xong</Button></Dialog.Close>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
