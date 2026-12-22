import { useEffect, useId, useMemo, useState, type ReactNode } from "react";

export type SortDirection = "asc" | "desc";

export interface TableSort {
  key: string;
  direction: SortDirection;
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null | undefined;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableFilter<T> {
  key: string;
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
  predicate: (row: T, value: string) => boolean;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  getSearchText: (row: T) => string;
  searchLabel: string;
  searchPlaceholder?: string;
  filters?: DataTableFilter<T>[];
  initialSort?: TableSort;
  initialPageSize?: number;
  pageSizeOptions?: number[];
  itemSingular: string;
  itemPlural: string;
  tableLabel: string;
  emptyFilteredTitle?: string;
  emptyFilteredDescription?: string;
  className?: string;
}

type PageItem = number | "ellipsis-start" | "ellipsis-end";

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25];

function compareValues(
  left: string | number | null | undefined,
  right: string | number | null | undefined,
  direction: SortDirection
): number {
  if (left == null && right == null) {
    return 0;
  }
  if (left == null) {
    return 1;
  }
  if (right == null) {
    return -1;
  }

  const comparison =
    typeof left === "number" && typeof right === "number"
      ? left - right
      : String(left).localeCompare(String(right), undefined, {
          numeric: true,
          sensitivity: "base"
        });

  return direction === "asc" ? comparison : -comparison;
}

function getPageItems(totalPages: number, currentPage: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((left, right) => left - right);
  const items: PageItem[] = [];

  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) {
      items.push(index === 1 ? "ellipsis-start" : "ellipsis-end");
    }
    items.push(page);
  });

  return items;
}

export default function DataTable<T>({
  rows,
  columns,
  rowKey,
  getSearchText,
  searchLabel,
  searchPlaceholder,
  filters,
  initialSort,
  initialPageSize = 5,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  itemSingular,
  itemPlural,
  tableLabel,
  emptyFilteredTitle = "No matching results",
  emptyFilteredDescription = "Try a different search term or filter.",
  className
}: DataTableProps<T>) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((filters ?? []).map((filter) => [filter.key, "ALL"]))
  );
  const [sort, setSort] = useState<TableSort | null>(initialSort ?? null);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(1);

  const activeFilters = filters ?? [];
  const query = search.trim().toLowerCase();

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (query && !getSearchText(row).toLowerCase().includes(query)) {
          return false;
        }
        return activeFilters.every((filter) => {
          const value = filterValues[filter.key] ?? "ALL";
          return value === "ALL" || filter.predicate(row, value);
        });
      }),
    [rows, query, activeFilters, filterValues, getSearchText]
  );

  const sortedRows = useMemo(() => {
    if (!sort) {
      return filteredRows;
    }
    const sortColumn = columns.find((column) => column.key === sort.key && column.sortValue);
    if (!sortColumn?.sortValue) {
      return filteredRows;
    }

    return [...filteredRows].sort((left, right) =>
      compareValues(sortColumn.sortValue!(left), sortColumn.sortValue!(right), sort.direction)
    );
  }, [filteredRows, columns, sort]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageRows = sortedRows.slice(startIndex, startIndex + pageSize);
  const pageItems = getPageItems(totalPages, currentPage);
  const hasActiveControls =
    search.trim().length > 0 ||
    activeFilters.some((filter) => (filterValues[filter.key] ?? "ALL") !== "ALL");

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  function clearControls() {
    setSearch("");
    setFilterValues(Object.fromEntries(activeFilters.map((filter) => [filter.key, "ALL"])));
    setPage(1);
  }

  function toggleSort(key: string) {
    setSort((current) => {
      if (!current || current.key !== key) {
        return { key, direction: "asc" };
      }
      return { key, direction: current.direction === "asc" ? "desc" : "asc" };
    });
    setPage(1);
  }

  const summary =
    sortedRows.length === 0
      ? `No ${itemPlural} match the current search and filters`
      : `Showing ${startIndex + 1}–${startIndex + pageRows.length} of ${sortedRows.length} ${
          sortedRows.length === 1 ? itemSingular : itemPlural
        }${sortedRows.length !== rows.length ? ` (filtered from ${rows.length})` : ""}`;

  return (
    <div className={`data-table${className ? ` ${className}` : ""}`}>
      <div className="table-toolbar">
        <label className="table-field table-search-field" htmlFor={searchId}>
          <span>{searchLabel}</span>
          <input
            id={searchId}
            type="search"
            value={search}
            placeholder={searchPlaceholder}
            autoComplete="off"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>

        {activeFilters.map((filter) => (
          <label className="table-field table-filter-field" key={filter.key}>
            <span>{filter.label}</span>
            <select
              value={filterValues[filter.key] ?? "ALL"}
              onChange={(event) => {
                const value = event.target.value;
                setFilterValues((current) => ({ ...current, [filter.key]: value }));
                setPage(1);
              }}
            >
              <option value="ALL">{filter.allLabel}</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}

        {hasActiveControls && (
          <button type="button" className="btn btn-small btn-ghost table-clear" onClick={clearControls}>
            Clear search & filters
          </button>
        )}
      </div>

      <div className="table-scroll">
        <table>
          <caption className="visually-hidden">{tableLabel}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const sortDirection = sort?.key === column.key ? sort.direction : null;
                const ariaSort = column.sortValue
                  ? sortDirection === "asc"
                    ? "ascending"
                    : sortDirection === "desc"
                      ? "descending"
                      : "none"
                  : undefined;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.headerClassName}
                    aria-sort={ariaSort}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        className={`table-sort${sortDirection ? " is-sorted" : ""}`}
                        onClick={() => toggleSort(column.key)}
                        title={`Sort by ${column.header}`}
                      >
                        <span>{column.header}</span>
                        <span className="table-sort-icon" aria-hidden="true">
                          {sortDirection === "asc" ? "↑" : sortDirection === "desc" ? "↓" : "↕"}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td className="table-empty" colSpan={columns.length}>
                  <strong>{emptyFilteredTitle}</strong>
                  <p>{emptyFilteredDescription}</p>
                  {hasActiveControls && (
                    <button type="button" className="btn btn-small" onClick={clearControls}>
                      Clear search & filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td key={column.key} className={column.cellClassName}>
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="table-footer">
        <p className="table-summary" role="status">
          {summary}
        </p>

        <div className="table-pagination">
          <label className="table-page-size">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <nav className="table-pager" aria-label={`${itemPlural} pagination`}>
            <button
              type="button"
              className="table-page-btn table-page-step"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
            <span className="table-page-links">
              {pageItems.map((item) =>
                typeof item === "number" ? (
                  <button
                    key={item}
                    type="button"
                    className="table-page-btn"
                    aria-label={`Page ${item}`}
                    aria-current={item === currentPage ? "page" : undefined}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </button>
                ) : (
                  <span key={item} className="table-ellipsis" aria-hidden="true">
                    …
                  </span>
                )
              )}
            </span>
            <button
              type="button"
              className="table-page-btn table-page-step"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}
