<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditService
{
    public function log(?Request $request, string $action, ?Model $entity = null, ?array $old = null, ?array $new = null): void
    {
        // At sign-in nobody is authenticated yet, so the account itself is the actor.
        $actor = $request?->user() ?? (str_ends_with($action, '.login') && $entity instanceof User ? $entity : null);
        AuditLog::create([
            'user_id' => $actor?->id,
            'actor_type' => $actor?->user_type,
            'action' => $action,
            'entity_type' => $entity ? $entity::class : null,
            'entity_id' => $entity?->getKey(),
            'old_values' => $old,
            'new_values' => $new,
            'ip_address' => $request?->ip(),
        ]);
    }

    /** Applies the update and records only the fields that really changed. */
    public function update(Request $request, string $action, Model $entity, array $data): void
    {
        $entity->fill($data);
        $dirty = array_keys($entity->getDirty());
        if ($dirty === []) {
            return;
        }
        $old = collect($dirty)->mapWithKeys(fn ($key) => [$key => $entity->getOriginal($key)])->all();
        $entity->save();
        $this->log($request, $action, $entity, $old, $entity->only($dirty));
    }
}
