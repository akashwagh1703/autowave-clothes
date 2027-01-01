<?php

namespace App\Services;

use App\Models\MediaAsset;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MediaService
{
    public function upload(UploadedFile $file, string $collection, ?int $userId, string $visibility = 'public'): MediaAsset
    {
        $allowed = [
            'image/jpeg', 'image/png', 'image/webp', 'image/avif',
            'video/mp4', 'application/pdf',
        ];

        if (! in_array($file->getMimeType(), $allowed, true)) {
            throw ValidationException::withMessages(['file' => 'This file type is not allowed.']);
        }

        if ($file->getSize() > 15 * 1024 * 1024) {
            throw ValidationException::withMessages(['file' => 'File size must be 15 MB or less.']);
        }

        $extension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
        $objectKey = $collection . '/' . now()->format('Y/m') . '/' . Str::uuid() . '.' . $extension;

        Storage::disk('s3')->put($objectKey, file_get_contents($file->getRealPath()), [
            'visibility' => $visibility === 'public' ? 'public' : 'private',
            'ContentType' => $file->getMimeType(),
        ]);

        return MediaAsset::create([
            'disk' => 's3',
            'bucket' => config('filesystems.disks.s3.bucket'),
            'object_key' => $objectKey,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size_bytes' => $file->getSize(),
            'visibility' => $visibility,
            'collection' => $collection,
            'uploaded_by' => $userId,
        ]);
    }
}
