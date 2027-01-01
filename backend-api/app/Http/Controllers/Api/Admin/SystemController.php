<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SeoMetadata;
use App\Models\SiteSetting;
use App\Models\User;
use App\Services\AuditService;
use App\Services\MediaService;
use App\Support\ApiResponse;
use App\Support\ShippingPolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SystemController extends Controller
{
    use ListsRecords;

    /** Every setting the storefront really uses: [group, key, label, type, validation]. */
    private const SETTINGS = [
        'offer_codes' => ['offers', 'codes', 'Coupons on the Offers page', 'text', ['nullable', 'string', 'max:300', 'regex:/^[A-Za-z0-9_\-, ]*$/']],
        'announcement' => ['general', 'announcement', 'Announcement bar', 'text', ['nullable', 'string', 'max:140']],
        'support_email' => ['contact', 'support_email', 'Support email', 'text', ['nullable', 'email', 'max:120']],
        'support_phone' => ['contact', 'support_phone', 'Support phone', 'text', ['nullable', 'string', 'max:20', 'regex:/^[0-9+\-\s()]{6,20}$/']],
        'support_hours' => ['contact', 'support_hours', 'Support hours', 'text', ['nullable', 'string', 'max:120']],
        'flat_rate' => ['shipping', 'flat_rate', 'Shipping charge', 'text', ['required', 'numeric', 'min:0', 'max:9999']],
        'free_above' => ['shipping', 'free_shipping_threshold', 'Free shipping above', 'text', ['required', 'numeric', 'min:0', 'max:999999']],
        'hero_slides' => ['hero', 'slides', 'Homepage slides', 'array', ['array', 'max:8']],
    ];

    public function settings()
    {
        $rows = SiteSetting::where('is_active', true)->get()->keyBy(fn ($row) => $row->setting_group . '.' . $row->setting_key);
        $values = collect(self::SETTINGS)->map(fn ($field) => $rows->get($field[0] . '.' . $field[1])?->setting_value)->all();
        $rates = ShippingPolicy::rates();

        return ApiResponse::success([
            ...$values,
            'flat_rate' => $rates['flat_rate'],
            'free_above' => $rates['free_above'],
            'hero_slides' => $values['hero_slides'] ?? [],
            'offer_codes' => $rows->has('offers.codes') ? (string) $values['offer_codes'] : config('autowave.advertised_coupons'),
        ]);
    }

    public function updateSettings(Request $request, AuditService $audit)
    {
        $rules = collect(self::SETTINGS)->map(fn ($field) => ['sometimes', ...$field[4]])->all();
        $link = ['nullable', 'string', 'max:300', 'regex:#^(/(?!/)|https://)#'];
        $data = $request->validate($rules + [
            'hero_slides.*.title' => ['nullable', 'string', 'max:120'],
            'hero_slides.*.subtitle' => ['nullable', 'string', 'max:240'],
            'hero_slides.*.cta' => ['nullable', 'string', 'max:40'],
            'hero_slides.*.href' => $link,
            'hero_slides.*.align' => ['nullable', 'in:left,center,right'],
            'hero_slides.*.desktop_image' => ['nullable', 'string', 'max:500'],
            'hero_slides.*.mobile_image' => ['nullable', 'string', 'max:500'],
        ], [
            'support_phone.regex' => 'Enter a valid phone number.',
            'hero_slides.*.href.regex' => 'Start the link with / for a page on this site, or https:// for another site.',
        ]);

        DB::transaction(function () use ($request, $data, $audit) {
            foreach (array_intersect_key($data, self::SETTINGS) as $name => $value) {
                [$group, $key, $label, $type] = self::SETTINGS[$name];
                $setting = SiteSetting::firstOrNew(['setting_group' => $group, 'setting_key' => $key], ['setting_label' => $label, 'setting_type' => $type]);
                if ($setting->exists && $setting->setting_value === $value && $setting->is_active && $setting->is_public) {
                    continue;
                }
                $old = $setting->setting_value;
                $setting->fill(['setting_value' => $value, 'is_public' => true, 'is_active' => true])->save();
                $audit->log($request, 'setting.updated', $setting, [$name => $old], [$name => $value]);
            }
        });

        return $this->settings();
    }

    public function uploadMedia(Request $request, MediaService $media)
    {
        abort_unless($request->user()->hasPermission('settings.manage') || $request->user()->hasPermission('catalogue.manage'), 403, 'You do not have permission to upload files.');
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,avif', 'max:15360'],
            'collection' => ['nullable', 'in:general,categories,banners'],
        ]);
        $asset = $media->upload($request->file('file'), $request->input('collection', 'general'), $request->user()->id, 'public');

        return ApiResponse::success(['id' => $asset->id, 'url' => $asset->url()], 'File uploaded', [], 201);
    }

    // ------------------------------------------------------------------- SEO

    public function seo(Request $request)
    {
        $query = SeoMetadata::query();
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('path', $like)->orWhereLike('meta_title', $like));
        if ($request->filled('index')) {
            $query->where('robots_index', $request->boolean('index'));
        }
        $this->sorted($query, $request, ['path', 'updated_at'], 'path', 'asc');

        return $this->listing($query, $request);
    }

    public function storeSeo(Request $request, AuditService $audit)
    {
        $seo = SeoMetadata::create($this->seoData($request) + ['entity_type' => 'page']);
        $audit->log($request, 'seo.created', $seo, null, $seo->only(['path', 'meta_title']));

        return ApiResponse::success($seo, 'SEO entry created', [], 201);
    }

    public function updateSeo(Request $request, SeoMetadata $seo, AuditService $audit)
    {
        $audit->update($request, 'seo.updated', $seo, $this->seoData($request, $seo));

        return ApiResponse::success($seo, 'SEO entry saved');
    }

    public function deleteSeo(Request $request, SeoMetadata $seo, AuditService $audit)
    {
        $audit->log($request, 'seo.deleted', $seo, $seo->only(['path', 'meta_title']));
        $seo->delete();

        return ApiResponse::success(null, 'SEO entry deleted');
    }

    private function seoData(Request $request, ?SeoMetadata $seo = null): array
    {
        $data = $request->validate([
            'path' => ['required', 'string', 'max:200', 'regex:#^/[a-z0-9/_\-]*$#i', Rule::unique('seo_metadata', 'path')->ignore($seo?->id)],
            'meta_title' => ['required', 'string', 'max:120'],
            'meta_description' => ['nullable', 'string', 'max:320'],
            'canonical_url' => ['nullable', 'url', 'max:250'],
            'og_image' => ['nullable', 'url', 'max:250'],
            'robots_index' => ['boolean'],
        ], ['path.regex' => 'Enter a page path that starts with /, for example /women.']);
        $data['path'] = $data['path'] === '/' ? '/' : rtrim($data['path'], '/');

        return $data;
    }

    // ------------------------------------------------------- Users and roles

    public function users(Request $request)
    {
        $query = User::query()->where('user_type', 'admin')->with('roles:id,name,slug');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('email', $like));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        if ($request->filled('role_id')) {
            $query->whereHas('roles', fn ($role) => $role->where('roles.id', (int) $request->query('role_id')));
        }
        $this->sorted($query, $request, ['name', 'created_at', 'last_login_at'], 'name', 'asc');

        return $this->listing($query, $request, fn ($user) => $this->presentUser($user));
    }

    public function storeUser(Request $request, AuditService $audit)
    {
        $data = $this->userData($request);
        $user = DB::transaction(function () use ($data) {
            $user = User::create(collect($data)->except('role_id')->all() + ['user_type' => 'admin', 'status' => 'active']);
            $user->roles()->sync([$data['role_id']]);

            return $user;
        });
        $audit->log($request, 'user.created', $user, null, $user->only(['name', 'email']));

        return ApiResponse::success($this->presentUser($user->load('roles')), 'User created', [], 201);
    }

    public function updateUser(Request $request, int $id, AuditService $audit)
    {
        $user = User::where('user_type', 'admin')->with('roles.permissions')->findOrFail($id);
        if ($user->id === $request->user()->id) {
            throw ValidationException::withMessages(['user' => 'You cannot change your own access. Ask another administrator.']);
        }
        $user->roles->each(fn ($role) => $this->assertMayGrant($request, $role));
        $data = $this->userData($request, $user);

        DB::transaction(function () use ($request, $user, $data, $audit) {
            $audit->update($request, 'user.updated', $user, collect($data)->except(['role_id', 'password'])->all());
            if (! $user->roles->pluck('id')->contains($data['role_id'])) {
                $user->roles()->sync([$data['role_id']]);
                $audit->log($request, 'user.role_changed', $user, ['roles' => $user->roles->pluck('name')], ['role_id' => $data['role_id']]);
            }
            if (! empty($data['password'])) {
                $user->update(['password' => $data['password']]);
                $audit->log($request, 'user.password_reset', $user);
            }
            if (! empty($data['password']) || $user->status !== 'active') {
                $user->tokens()->delete();
            }
        });

        return ApiResponse::success($this->presentUser($user->fresh('roles')), 'User saved');
    }

    private function userData(Request $request, ?User $user = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users', 'email')->ignore($user?->id)],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:8', 'max:100'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);
        $this->assertMayGrant($request, Role::with('permissions')->find($data['role_id']));

        return $data;
    }

    private function presentUser(User $user): array
    {
        $role = $user->roles->first();

        return [
            ...$user->only(['id', 'name', 'email', 'status', 'last_login_at', 'created_at']),
            'role_id' => $role?->id,
            'role' => $role?->name,
            'is_super' => $role?->slug === 'super-admin',
        ];
    }

    public function roles()
    {
        return ApiResponse::success([
            'roles' => Role::with('permissions:id,slug')->withCount('users')->orderBy('id')->get()->map(fn ($role) => [
                ...$role->only(['id', 'name', 'slug', 'description', 'users_count']),
                'permissions' => $role->permissions->pluck('slug'),
                'locked' => $role->slug === 'super-admin',
            ]),
            'permissions' => Permission::orderBy('id')->get(['id', 'name', 'slug', 'group_name']),
        ]);
    }

    public function storeRole(Request $request, AuditService $audit)
    {
        $data = $this->roleData($request);
        $role = DB::transaction(function () use ($data) {
            $role = Role::create([
                'name' => $data['name'],
                'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(4)),
                'guard' => 'admin',
                'description' => $data['description'] ?? null,
            ]);
            $role->permissions()->sync(Permission::whereIn('slug', $data['permissions'])->pluck('id'));

            return $role;
        });
        $audit->log($request, 'role.created', $role, null, $data);

        return ApiResponse::success($role->only(['id', 'name']), 'Role created', [], 201);
    }

    public function updateRole(Request $request, Role $role, AuditService $audit)
    {
        $this->assertEditable($request, $role);
        $data = $this->roleData($request, $role);
        $old = $role->permissions->pluck('slug')->all();
        DB::transaction(function () use ($role, $data) {
            $role->update(['name' => $data['name'], 'description' => $data['description'] ?? null]);
            $role->permissions()->sync(Permission::whereIn('slug', $data['permissions'])->pluck('id'));
        });
        $audit->log($request, 'role.updated', $role, ['permissions' => $old], ['permissions' => $data['permissions']]);

        return ApiResponse::success($role->only(['id', 'name']), 'Role saved');
    }

    public function deleteRole(Request $request, Role $role, AuditService $audit)
    {
        $this->assertEditable($request, $role);
        if ($role->users()->exists()) {
            throw ValidationException::withMessages(['role' => 'Move the users of this role to another role first.']);
        }
        $audit->log($request, 'role.deleted', $role, ['name' => $role->name]);
        $role->delete();

        return ApiResponse::success(null, 'Role deleted');
    }

    private function roleData(Request $request, ?Role $role = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:60', Rule::unique('roles', 'name')->ignore($role?->id)],
            'description' => ['nullable', 'string', 'max:200'],
            'permissions' => ['required', 'array', 'min:1'],
            'permissions.*' => ['string', 'exists:permissions,slug'],
        ], ['permissions.required' => 'Choose at least one permission.']);
        $this->assertHolds($request, $data['permissions']);

        return $data;
    }

    private function assertEditable(Request $request, Role $role): void
    {
        if ($role->slug === 'super-admin') {
            throw ValidationException::withMessages(['role' => 'The Super Admin role cannot be changed.']);
        }
        if ($request->user()->roles()->whereKey($role->id)->exists()) {
            throw ValidationException::withMessages(['role' => 'You cannot change your own role.']);
        }
        $this->assertHolds($request, $role->permissions->pluck('slug')->all());
    }

    private function assertMayGrant(Request $request, Role $role): void
    {
        if ($role->slug === 'super-admin' && ! $request->user()->roles()->where('slug', 'super-admin')->exists()) {
            throw ValidationException::withMessages(['role_id' => 'Only a Super Admin can manage Super Admin accounts.']);
        }
        $this->assertHolds($request, $role->permissions->pluck('slug')->all(), 'role_id');
    }

    /** Nobody can hand out access they do not have themselves. */
    private function assertHolds(Request $request, array $permissions, string $field = 'permissions'): void
    {
        foreach ($permissions as $permission) {
            if (! $request->user()->hasPermission($permission)) {
                throw ValidationException::withMessages([$field => 'You can only manage access that you have yourself.']);
            }
        }
    }
}
