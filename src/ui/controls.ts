/**
 * Custom Swiss Workshop accessible checkboxes and dropdown menus.
 * Zero innerHTML, zero external dependencies.
 *
 * Features:
 * - Checkboxes: app-drawn square with animated SVG checkmark stroke & clear focus outline.
 * - Dropdowns: portal menu mounted on document.body (never clipped by panels),
 *   keyboard navigation (Arrows, Home, End, Enter, Space, Escape, type-to-jump),
 *   search filter for long lists, and mobile bottom sheet (<= 640px).
 */

import { createIcon } from './icons';

const SVG_NS = 'http://www.w3.org/2000/svg';
let uidSeq = 0;

export interface CustomCheckboxOptions {
  label: string;
  checked?: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}

export interface CustomCheckboxControl {
  el: HTMLLabelElement;
  input: HTMLInputElement;
  setChecked: (v: boolean) => void;
  setLabel: (text: string) => void;
  setDisabled: (disabled: boolean) => void;
}

export function createCustomCheckbox(opts: CustomCheckboxOptions): CustomCheckboxControl {
  const label = document.createElement('label');
  label.className = 'ft-checkbox';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.className = 'ft-checkbox__input';
  input.checked = Boolean(opts.checked);
  input.disabled = Boolean(opts.disabled);

  const box = document.createElement('span');
  box.className = 'ft-checkbox__box';
  box.setAttribute('aria-hidden', 'true');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.classList.add('ft-checkbox__check');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3.2 8.4 L6.6 11.6 L12.8 4.6');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  box.appendChild(svg);

  const textSpan = document.createElement('span');
  textSpan.className = 'ft-checkbox__label';
  textSpan.textContent = opts.label;

  label.append(input, box, textSpan);

  if (opts.onChange) {
    input.addEventListener('change', () => opts.onChange?.(input.checked));
  }

  return {
    el: label,
    input,
    setChecked(v: boolean) {
      input.checked = v;
    },
    setLabel(text: string) {
      textSpan.textContent = text;
    },
    setDisabled(disabled: boolean) {
      input.disabled = disabled;
      label.classList.toggle('is-disabled', disabled);
    },
  };
}

export interface CustomSelectOption {
  value: string;
  label: string;
}

export interface CustomSelectOptions {
  options: CustomSelectOption[];
  value?: string;
  ariaLabel: string;
  sheetTitle?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchable?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onChange?: (value: string) => void;
}

export interface CustomSelectControl {
  el: HTMLDivElement;
  trigger: HTMLButtonElement;
  getValue: () => string;
  setValue: (val: string) => void;
  setOptions: (options: CustomSelectOption[], keepValue?: boolean) => void;
  setDisabled: (disabled: boolean) => void;
  destroy: () => void;
}

export function createCustomSelect(opts: CustomSelectOptions): CustomSelectControl {
  const idBase = `ft-sel-${++uidSeq}`;
  let options = [...opts.options];
  let currentValue = opts.value ?? options[0]?.value ?? '';
  let isOpen = false;
  let activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === currentValue)
  );
  let filterQuery = '';
  let typeaheadBuf = '';
  let typeaheadTimer: ReturnType<typeof setTimeout> | null = null;

  const wrap = document.createElement('div');
  wrap.className = `ft-select${opts.compact ? ' ft-select--compact' : ''}`;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = `${idBase}-trigger`;
  trigger.className = 'ft-select__trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', `${idBase}-listbox`);
  trigger.setAttribute('aria-label', opts.ariaLabel);
  trigger.disabled = Boolean(opts.disabled);

  const valueSpan = document.createElement('span');
  valueSpan.className = 'ft-select__value';

  const chevron = createIcon('chevronDown', 14);
  chevron.classList.add('ft-select__chevron');

  trigger.append(valueSpan, chevron);
  wrap.appendChild(trigger);

  // Portal overlay elements (mounted to document.body when open)
  let backdropEl: HTMLDivElement | null = null;
  let menuEl: HTMLDivElement | null = null;
  let listEl: HTMLDivElement | null = null;
  let searchEl: HTMLInputElement | null = null;

  const updateTriggerLabel = () => {
    const found = options.find((o) => o.value === currentValue) ?? options[0];
    valueSpan.textContent = found ? found.label : '';
  };

  const getFiltered = (): CustomSelectOption[] => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  };

  const isMobileSheet = (): boolean => window.innerWidth <= 640;

  const renderOptions = () => {
    if (!listEl) return;
    const visible = getFiltered();
    listEl.replaceChildren();

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ft-select__empty';
      empty.textContent = opts.emptyText ?? 'No match';
      listEl.appendChild(empty);
      return;
    }

    if (activeIndex >= visible.length) activeIndex = visible.length - 1;
    if (activeIndex < 0) activeIndex = 0;

    for (let i = 0; i < visible.length; i++) {
      const opt = visible[i]!;
      const item = document.createElement('button');
      item.type = 'button';
      item.id = `${idBase}-opt-${i}`;
      item.className = 'ft-select__option';
      item.setAttribute('role', 'option');
      const selected = opt.value === currentValue;
      item.setAttribute('aria-selected', String(selected));
      if (selected) item.classList.add('is-selected');
      if (i === activeIndex) item.classList.add('is-active');

      const lbl = document.createElement('span');
      lbl.className = 'ft-select__option-label';
      lbl.textContent = opt.label;
      item.appendChild(lbl);

      if (selected) {
        const chk = createIcon('check', 14);
        chk.classList.add('ft-select__check');
        item.appendChild(chk);
      }

      item.addEventListener('pointerenter', () => {
        activeIndex = i;
        syncActiveClass();
      });
      item.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectOption(opt.value);
      });

      listEl.appendChild(item);
    }

    const activeId = visible[activeIndex] ? `${idBase}-opt-${activeIndex}` : '';
    if (activeId) {
      trigger.setAttribute('aria-activedescendant', activeId);
      listEl.setAttribute('aria-activedescendant', activeId);
    }
  };

  const syncActiveClass = () => {
    if (!listEl) return;
    const children = listEl.querySelectorAll<HTMLElement>('.ft-select__option');
    children.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === activeIndex);
      if (idx === activeIndex) {
        el.scrollIntoView({ block: 'nearest' });
        trigger.setAttribute('aria-activedescendant', el.id);
      }
    });
  };

  const positionMenu = () => {
    if (!menuEl || isMobileSheet()) return;
    const rect = trigger.getBoundingClientRect();
    const minW = Math.max(rect.width, 160);
    const maxW = Math.min(340, window.innerWidth - 16);
    menuEl.style.minWidth = `${Math.min(minW, maxW)}px`;
    menuEl.style.maxWidth = `${maxW}px`;

    const menuRect = menuEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < Math.min(260, menuRect.height + 16) && spaceAbove > spaceBelow;

    const top = openUp
      ? Math.max(8, rect.top - menuRect.height - 4)
      : Math.min(window.innerHeight - menuRect.height - 8, rect.bottom + 4);
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - Math.max(minW, menuRect.width) - 8)
    );

    menuEl.style.top = `${top}px`;
    menuEl.style.left = `${left}px`;
  };

  const onOutsidePointer = (e: PointerEvent) => {
    const target = e.target as Node | null;
    if (!target) return;
    if (wrap.contains(target) || menuEl?.contains(target)) return;
    closeMenu(false);
  };

  const onViewportChange = () => {
    if (!isOpen) return;
    if (isMobileSheet()) return;
    positionMenu();
  };

  const closeMenu = (restoreFocus: boolean) => {
    if (!isOpen) return;
    isOpen = false;
    filterQuery = '';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    wrap.classList.remove('is-open');

    window.removeEventListener('pointerdown', onOutsidePointer, true);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('scroll', onViewportChange, true);

    backdropEl?.remove();
    menuEl?.remove();
    backdropEl = null;
    menuEl = null;
    listEl = null;
    searchEl = null;

    if (restoreFocus) trigger.focus();
  };

  const selectOption = (val: string) => {
    const changed = val !== currentValue;
    currentValue = val;
    updateTriggerLabel();
    closeMenu(true);
    if (changed) opts.onChange?.(val);
  };

  const handleMenuKeyDown = (e: KeyboardEvent) => {
    const visible = getFiltered();
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visible.length > 0) {
        activeIndex = (activeIndex + 1) % visible.length;
        syncActiveClass();
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visible.length > 0) {
        activeIndex = (activeIndex - 1 + visible.length) % visible.length;
        syncActiveClass();
      }
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      activeIndex = 0;
      syncActiveClass();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      activeIndex = Math.max(0, visible.length - 1);
      syncActiveClass();
      return;
    }
    if (e.key === 'Enter' || (e.key === ' ' && document.activeElement !== searchEl)) {
      e.preventDefault();
      const chosen = visible[activeIndex];
      if (chosen) selectOption(chosen.value);
      return;
    }
    if (e.key === 'Tab') {
      closeMenu(false);
      return;
    }

    // Type-to-jump when search box isn't focused
    if (
      document.activeElement !== searchEl &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      typeaheadBuf += e.key.toLowerCase();
      if (typeaheadTimer) clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => {
        typeaheadBuf = '';
      }, 650);
      const matchIdx = visible.findIndex((o) =>
        o.label.toLowerCase().startsWith(typeaheadBuf)
      );
      if (matchIdx >= 0) {
        activeIndex = matchIdx;
        syncActiveClass();
      }
    }
  };

  const openMenu = () => {
    if (isOpen || trigger.disabled) return;
    isOpen = true;
    filterQuery = '';
    activeIndex = Math.max(
      0,
      options.findIndex((o) => o.value === currentValue)
    );
    trigger.setAttribute('aria-expanded', 'true');
    wrap.classList.add('is-open');

    const mobile = isMobileSheet();
    const showSearch = opts.searchable ?? options.length >= 7;

    if (mobile) {
      backdropEl = document.createElement('div');
      backdropEl.className = 'ft-select-backdrop';
      backdropEl.addEventListener('click', () => closeMenu(true));
      document.body.appendChild(backdropEl);
    }

    menuEl = document.createElement('div');
    menuEl.className = mobile ? 'ft-select-sheet' : 'ft-select-menu';
    menuEl.addEventListener('keydown', handleMenuKeyDown);

    if (mobile) {
      const sheetHead = document.createElement('div');
      sheetHead.className = 'ft-select-sheet__head';
      const title = document.createElement('span');
      title.className = 'ft-select-sheet__title';
      title.textContent = opts.sheetTitle ?? opts.ariaLabel;
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn--ghost btn--sm';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.appendChild(createIcon('close', 15));
      closeBtn.addEventListener('click', () => closeMenu(true));
      sheetHead.append(title, closeBtn);
      menuEl.appendChild(sheetHead);
    }

    if (showSearch) {
      const searchWrap = document.createElement('div');
      searchWrap.className = 'ft-select__search-wrap';
      searchEl = document.createElement('input');
      searchEl.type = 'search';
      searchEl.className = 'ft-select__search';
      searchEl.placeholder = opts.searchPlaceholder ?? 'Filter…';
      searchEl.setAttribute('aria-label', opts.searchPlaceholder ?? 'Filter options');
      searchEl.addEventListener('input', () => {
        filterQuery = searchEl?.value ?? '';
        activeIndex = 0;
        renderOptions();
      });
      searchWrap.appendChild(searchEl);
      menuEl.appendChild(searchWrap);
    }

    listEl = document.createElement('div');
    listEl.id = `${idBase}-listbox`;
    listEl.className = 'ft-select__list';
    listEl.setAttribute('role', 'listbox');
    listEl.setAttribute('aria-label', opts.ariaLabel);
    listEl.tabIndex = -1;
    menuEl.appendChild(listEl);

    document.body.appendChild(menuEl);
    renderOptions();
    positionMenu();

    window.addEventListener('pointerdown', onOutsidePointer, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    if (searchEl) {
      searchEl.focus();
    } else {
      listEl.focus();
    }
    syncActiveClass();
  };

  trigger.addEventListener('click', () => {
    if (isOpen) closeMenu(true);
    else openMenu();
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) openMenu();
      else handleMenuKeyDown(e);
      return;
    }
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      closeMenu(true);
      return;
    }
    // Type-to-jump directly on closed trigger
    if (!isOpen && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typeaheadBuf += e.key.toLowerCase();
      if (typeaheadTimer) clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => {
        typeaheadBuf = '';
      }, 650);
      const match = options.find((o) => o.label.toLowerCase().startsWith(typeaheadBuf));
      if (match) {
        currentValue = match.value;
        updateTriggerLabel();
        opts.onChange?.(match.value);
      }
    }
  });

  updateTriggerLabel();

  return {
    el: wrap,
    trigger,
    getValue: () => currentValue,
    setValue(val: string) {
      currentValue = val;
      updateTriggerLabel();
    },
    setOptions(next: CustomSelectOption[], keepValue = true) {
      options = [...next];
      if (!keepValue || !options.some((o) => o.value === currentValue)) {
        currentValue = options[0]?.value ?? '';
      }
      updateTriggerLabel();
      if (isOpen) renderOptions();
    },
    setDisabled(disabled: boolean) {
      trigger.disabled = disabled;
      if (disabled && isOpen) closeMenu(false);
    },
    destroy() {
      closeMenu(false);
      if (typeaheadTimer) clearTimeout(typeaheadTimer);
    },
  };
}
