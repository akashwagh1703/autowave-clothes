<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class MediaAsset extends Model
{
    protected $fillable = [
        'disk', 'bucket', 'object_key', 'original_name', 'mime_type',
        'size_bytes', 'visibility', 'collection', 'uploaded_by', 'meta',
    ];

    protected function casts(): array
    {
        return ['meta' => 'array'];
    }

    public function url(): ?string
    {
        if ($this->visibility === 'public') {
            return Storage::disk($this->disk)->url($this->object_key);
        }

        return Storage::disk($this->disk)->temporaryUrl($this->object_key, now()->addMinutes(20));
    }
}
