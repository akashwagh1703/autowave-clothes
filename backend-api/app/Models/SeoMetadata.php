<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SeoMetadata extends Model
{
    protected $table = 'seo_metadata';

    protected $fillable = [
        'entity_type', 'entity_id', 'path', 'meta_title', 'meta_description',
        'canonical_url', 'og_image', 'robots_index',
    ];

    protected function casts(): array
    {
        return ['robots_index' => 'boolean'];
    }
}
