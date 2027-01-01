<?php

namespace App\Http\Controllers\Concerns;

use App\Support\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\Request;

/**
 * Shared search, sort, date-range and pagination behaviour for portal listings.
 */
trait ListsRecords
{
    protected string $displayTimezone = 'Asia/Kolkata';

    protected function search($query, Request $request, callable $apply)
    {
        $term = trim((string) $request->query('q', ''));
        if ($term !== '') {
            $like = '%' . addcslashes($term, '%_\\') . '%';
            $query->where(fn ($inner) => $apply($inner, $like));
        }

        return $query;
    }

    /** Dates are picked in Indian time but stored in UTC. */
    protected function dateRange($query, Request $request, string $column = 'created_at')
    {
        $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);
        if ($request->filled('from')) {
            $query->where($column, '>=', $this->startOfDay($request->query('from')));
        }
        if ($request->filled('to')) {
            $query->where($column, '<=', $this->endOfDay($request->query('to')));
        }

        return $query;
    }

    protected function startOfDay(string $date): Carbon
    {
        return Carbon::parse($date, $this->displayTimezone)->startOfDay()->utc();
    }

    protected function endOfDay(string $date): Carbon
    {
        return Carbon::parse($date, $this->displayTimezone)->endOfDay()->utc();
    }

    /** Only whitelisted columns can be sorted on. */
    protected function sorted($query, Request $request, array $allowed, string $default = 'created_at', string $defaultDirection = 'desc')
    {
        $sort = (string) $request->query('sort', '');
        $column = in_array($sort, $allowed, true) ? $sort : $default;
        $direction = in_array($sort, $allowed, true)
            ? ($request->query('dir') === 'asc' ? 'asc' : 'desc')
            : $defaultDirection;

        return $query->orderBy($column, $direction)->orderBy($query->getModel()->getQualifiedKeyName(), 'desc');
    }

    protected function listing($query, Request $request, ?callable $map = null, array $meta = [])
    {
        $perPage = max(5, min(100, (int) $request->query('per_page', 20)));
        $page = $query->paginate($perPage);
        $items = collect($page->items());

        return ApiResponse::success(($map ? $items->map($map) : $items)->values(), 'Data fetched successfully', [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ] + $meta);
    }

    /** SQL expression for the Indian calendar day of a UTC timestamp column. */
    protected function localDay($query, string $column): string
    {
        return $query->getConnection()->getDriverName() === 'sqlite'
            ? "DATE($column, '+330 minutes')"
            : "DATE($column + interval '330 minutes')";
    }

    protected function csv(string $filename, array $header, iterable $rows)
    {
        return response()->streamDownload(function () use ($header, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, ',', '"', '');
            foreach ($rows as $row) {
                fputcsv($out, array_map([$this, 'csvCell'], $row), ',', '"', '');
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Stops spreadsheet apps from running customer-entered text as a formula. */
    private function csvCell(mixed $value): string
    {
        $text = (string) $value;

        return $text !== '' && ! is_numeric($text) && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'" . $text : $text;
    }
}
