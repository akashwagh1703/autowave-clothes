<?php

namespace App\Console\Commands;

use App\Models\Category;
use App\Models\MediaAsset;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SiteSetting;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AlignNightwearCatalogue extends Command
{
    protected $signature = 'autowave:align-nightwear';

    protected $description = 'Align catalogue, pricing and website copy to the AutoWave nightwear business.';

    public function handle(): int
    {
        $admin = User::query()->where('user_type', 'admin')->first();
        $womenVendor = Vendor::query()->where('code', 'VNDNORTH')->first();
        $kidsVendor = Vendor::query()->where('code', 'VNDKIDS')->first();

        if (! $admin || ! $womenVendor || ! $kidsVendor) {
            $this->error('Seed admin and vendors before aligning the catalogue.');

            return self::FAILURE;
        }

        Product::query()->whereNotIn('sku', $this->nightwearSkus())->update(['status' => 'archived']);
        Category::query()->whereIn('slug', ['women-dresses', 'women-kurtas', 'kids-girls', 'kids-boys', 'kidswear'])->update(['is_active' => false]);

        $women = $this->category('Women', 'women', 'women', 1, 'Night suits, nighties and pajama sets for everyday rest.');
        $girls = $this->category('Girls', 'girls', 'girls', 2, 'Soft sleepwear for girls, with age-based sizes.');
        $kids = $this->category('Kids', 'kids', 'kids', 3, 'Night suits and sleepwear for children and babies.');

        $womenSubs = [
            'cotton-night-suits' => 'Cotton night suits',
            'printed-nighties' => 'Printed nighties',
            'two-piece-pajama-sets' => 'Two-piece pajama sets',
            'shorts-tshirt-sets' => 'Shorts and T-shirt sets',
            'premium-nightwear' => 'Premium nightwear',
            'lounge-nightwear-sets' => 'Lounge nightwear sets',
        ];
        $girlsSubs = [
            'girls-cotton-night-suits' => 'Girls cotton night suits',
            'girls-printed-night-dresses' => 'Printed night dresses',
            'girls-pajama-sets' => 'Pajama sets',
            'girls-shorts-sets' => 'Shorts sets',
            'girls-comfortable-sleepwear' => 'Comfortable sleepwear',
        ];
        $kidsSubs = [
            'kids-night-suits' => 'Kids night suits',
            'baby-sleepwear' => 'Baby sleepwear',
            'kids-cotton-pajama-sets' => 'Cotton pajama sets',
            'kids-printed-sleepwear' => 'Printed sleepwear',
            'seasonal-nightwear' => 'Seasonal nightwear',
        ];

        $womenMap = $this->subcategories($women, $womenSubs);
        $girlsMap = $this->subcategories($girls, $girlsSubs);
        $kidsMap = $this->subcategories($kids, $kidsSubs);

        $hero = $this->catalogueImage('hero-1.jpg', 'Comfort Starts at Home', 'hero', $admin->id, 1600, 900, [206, 77, 77]);
        $heroTwo = $this->catalogueImage('hero-2.jpg', 'Girls nightwear', 'hero', $admin->id, 1600, 900, [232, 143, 145]);
        $heroThree = $this->catalogueImage('hero-3.jpg', 'Kids nightwear', 'hero', $admin->id, 1600, 900, [92, 142, 196]);
        $heroFour = $this->catalogueImage('hero-4.jpg', 'Home comfort', 'hero', $admin->id, 1600, 900, [113, 59, 89]);
        $womenImage = $this->catalogueImage('category-women.jpg', 'Women', 'categories', $admin->id, 900, 1200, [92, 142, 196]);
        $girlsImage = $this->catalogueImage('category-girls.jpg', 'Girls', 'categories', $admin->id, 900, 1200, [156, 118, 186]);
        $kidsImage = $this->catalogueImage('category-kids.jpg', 'Kids', 'categories', $admin->id, 900, 1200, [86, 132, 186]);
        $women->update(['image_media_id' => $womenImage?->id]);
        $girls->update(['image_media_id' => $girlsImage?->id]);
        $kids->update(['image_media_id' => $kidsImage?->id]);

        foreach ($this->catalog($womenMap, $girlsMap, $kidsMap, $womenVendor, $kidsVendor) as $index => $item) {
            $this->upsertProduct($item, $admin->id, $index + 1);
        }

        $this->setting('general', 'announcement', 'Announcement bar', 'Nightwear for women, girls and kids. Shipping ₹79, complimentary above ₹1,499.');
        $this->setting('branding', 'tagline', 'Tagline', 'Comfort Starts at Home.');
        $this->setting('homepage', 'hero_title', 'Hero title', 'Comfort Starts at Home.');
        $this->setting('homepage', 'hero_subtitle', 'Hero subtitle', 'Discover comfortable and beautiful nightwear for women, girls and kids.');
        $this->setting('homepage', 'hero_cta', 'Hero CTA', 'Explore Collection');
        $this->setting('shipping', 'free_shipping_threshold', 'Free shipping threshold', '1499', false);

        SiteSetting::updateOrCreate(
            ['setting_group' => 'hero', 'setting_key' => 'slides'],
            [
                'setting_label' => 'Hero slides',
                'setting_type' => 'array',
                'setting_value' => [
                    [
                        'title' => 'Comfort Starts at Home.',
                        'subtitle' => 'Discover comfortable and beautiful nightwear for women, girls and kids.',
                        'cta' => 'Shop Women',
                        'href' => '/women',
                        'align' => 'left',
                        'desktop_image' => $hero?->url(),
                        'mobile_image' => $hero?->url(),
                    ],
                    [
                        'title' => 'Soft nights for girls.',
                        'subtitle' => 'Colourful cotton sleepwear with age-based sizes.',
                        'cta' => 'Shop Girls',
                        'href' => '/girls',
                        'align' => 'left',
                        'desktop_image' => $heroTwo?->url(),
                        'mobile_image' => $heroTwo?->url(),
                    ],
                    [
                        'title' => 'Easy sleepwear for kids.',
                        'subtitle' => 'Night suits and baby sleepwear for everyday rest.',
                        'cta' => 'Shop Kids',
                        'href' => '/kids',
                        'align' => 'left',
                        'desktop_image' => $heroThree?->url(),
                        'mobile_image' => $heroThree?->url(),
                    ],
                    [
                        'title' => 'New arrivals for home.',
                        'subtitle' => 'Fresh prints and easy cotton sets for the night.',
                        'cta' => 'Shop New Arrivals',
                        'href' => '/new',
                        'align' => 'left',
                        'desktop_image' => $heroFour?->url(),
                        'mobile_image' => $heroFour?->url(),
                    ],
                ],
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 1,
            ]
        );

        $this->info('Nightwear catalogue aligned.');

        return self::SUCCESS;
    }

    private function nightwearSkus(): array
    {
        return ['NW1001', 'NW1002', 'NW1003', 'NW1004', 'NW1005', 'NW1006', 'NG2001', 'NG2002', 'NG2003', 'NG2004', 'NK3001', 'NK3002', 'NK3003', 'NK3004'];
    }

    private function category(string $name, string $slug, string $audience, int $sort, string $description): Category
    {
        return Category::updateOrCreate(
            ['slug' => $slug],
            ['name' => $name, 'audience' => $audience, 'sort_order' => $sort, 'description' => $description, 'is_active' => true, 'parent_id' => null]
        );
    }

    private function subcategories(Category $parent, array $items): array
    {
        $map = [];
        $sort = 1;
        foreach ($items as $slug => $name) {
            $map[$slug] = Category::updateOrCreate(
                ['slug' => $slug],
                [
                    'name' => $name,
                    'audience' => $parent->audience,
                    'parent_id' => $parent->id,
                    'sort_order' => $sort++,
                    'is_active' => true,
                    'description' => $name,
                ]
            );
        }

        return $map;
    }

    private function catalog(array $women, array $girls, array $kids, Vendor $womenVendor, Vendor $kidsVendor): array
    {
        return [
            ['NW1001', 'Blue Checked Cotton Night Suit', 'cotton-night-suit', 'women', $women['cotton-night-suits'], 999, 799, 'Cotton', 'Blue check', true, true, true, ['cotton', 'everyday'], $womenVendor, [['S', 'Blue'], ['M', 'Blue'], ['L', 'Blue'], ['XL', 'Blue']]],
            ['NW1002', 'Pink Floral Nightie', 'printed-nightie', 'women', $women['printed-nighties'], 699, 549, 'Cotton', 'Floral print', true, false, true, ['cotton'], $womenVendor, [['S', 'Pink'], ['M', 'Pink'], ['L', 'Pink']]],
            ['NW1003', 'Maroon Checked Pajama Set', 'two-piece-pajama-set', 'women', $women['two-piece-pajama-sets'], 1099, 899, 'Cotton', 'Maroon check', false, true, true, ['cotton', 'everyday'], $womenVendor, [['S', 'Maroon'], ['M', 'Maroon'], ['L', 'Maroon']]],
            ['NW1004', 'Teal Striped Shorts Set', 'shorts-and-t-shirt-set', 'women', $women['shorts-tshirt-sets'], 599, 499, 'Cotton', 'Teal stripe', false, false, true, ['cotton'], $womenVendor, [['S', 'Teal'], ['M', 'Teal'], ['L', 'Teal']]],
            ['NW1005', 'Plum Premium Nightwear Set', 'premium-nightwear-set', 'women', $women['premium-nightwear'], 1499, 1299, null, 'Gold dot', true, true, false, ['premium', 'matching'], $womenVendor, [['S', 'Plum'], ['M', 'Plum'], ['L', 'Plum']]],
            ['NW1006', 'Ivory Lounge Nightwear Set', 'lounge-nightwear-set', 'women', $women['lounge-nightwear-sets'], 1299, 1099, null, 'Solid', false, true, false, ['premium'], $womenVendor, [['M', 'Ivory'], ['L', 'Ivory'], ['XL', 'Ivory']]],
            ['NG2001', 'Purple Checked Girls Night Suit', 'girls-cotton-night-suit', 'girls', $girls['girls-cotton-night-suits'], 799, 699, 'Cotton', 'Purple check', true, true, true, ['cotton', 'everyday', 'matching'], $kidsVendor, [['3-4Y', 'Purple'], ['5-6Y', 'Purple'], ['7-8Y', 'Purple']]],
            ['NG2002', 'Lemon Printed Girls Night Dress', 'girls-printed-night-dress', 'girls', $girls['girls-printed-night-dresses'], 649, 549, 'Cotton', 'Lemon print', false, false, true, ['cotton'], $kidsVendor, [['3-4Y', 'Yellow'], ['5-6Y', 'Yellow']]],
            ['NG2003', 'Coral Striped Girls Pajama Set', 'girls-pajama-set', 'girls', $girls['girls-pajama-sets'], 699, 599, 'Cotton', 'Coral stripe', true, false, false, ['cotton'], $kidsVendor, [['4-5Y', 'Coral'], ['6-7Y', 'Coral']]],
            ['NG2004', 'Sage Girls Shorts Set', 'girls-shorts-set', 'girls', $girls['girls-shorts-sets'], 549, 449, 'Cotton', 'Solid', false, true, true, ['cotton'], $kidsVendor, [['3-4Y', 'Sage'], ['5-6Y', 'Sage']]],
            ['NK3001', 'Blue Checked Kids Night Suit', 'kids-night-suit', 'kids', $kids['kids-night-suits'], 699, 599, 'Cotton', 'Blue check', true, true, true, ['cotton'], $kidsVendor, [['2-3Y', 'Blue'], ['4-5Y', 'Blue'], ['6-7Y', 'Blue']]],
            ['NK3002', 'Ivory Baby Sleepwear', 'baby-sleepwear', 'kids', $kids['baby-sleepwear'], 499, 399, 'Cotton', 'Blush dot', false, false, true, ['cotton'], $kidsVendor, [['0-6M', 'Ivory'], ['6-12M', 'Ivory']]],
            ['NK3003', 'Green Checked Kids Pajama Set', 'kids-cotton-pajama-set', 'kids', $kids['kids-cotton-pajama-sets'], 599, 499, 'Cotton', 'Green check', true, false, false, ['cotton'], $kidsVendor, [['2-3Y', 'Green'], ['4-5Y', 'Green']]],
            ['NK3004', 'Pink Floral Kids Sleepwear', 'kids-printed-sleepwear', 'kids', $kids['kids-printed-sleepwear'], 649, 549, 'Cotton', 'Floral print', false, true, true, ['cotton'], $kidsVendor, [['3-4Y', 'Pink'], ['5-6Y', 'Pink']]],
        ];
    }

    private function upsertProduct(array $item, int $adminId, int $sort): void
    {
        [$sku, $name, $slug, $audience, $category, $mrp, $price, $fabric, $print, $featured, $best, $new, $collections, $vendor, $variants] = $item;

        $product = Product::updateOrCreate(
            ['sku' => $sku],
            [
                'category_id' => $category->id,
                'name' => $name,
                'slug' => $slug,
                'audience' => $audience,
                'short_description' => $name . ' from AutoWave Clothes.',
                'description' => $name . ' is part of the AutoWave Clothes nightwear range for everyday comfort at home.',
                'fabric' => $fabric,
                'print_name' => $print,
                'wash_care' => 'Follow the wash-care label supplied with the garment.',
                'shipping_info' => 'Dispatched in AutoWave or plain packaging.',
                'details' => [
                    'Audience' => ucfirst($audience),
                    'Category' => $category->name,
                ],
                'mrp' => $mrp,
                'selling_price' => $price,
                'status' => 'published',
                'is_featured' => $featured,
                'is_best_seller' => $best,
                'is_new_arrival' => $new,
                'is_trending' => $best,
                'homepage_sort' => $sort,
                'return_eligible' => true,
                'exchange_eligible' => true,
                'seo_title' => $name,
                'seo_description' => 'Shop ' . $name . ' nightwear from AutoWave Clothes.',
                'collections' => $collections,
            ]
        );

        $product->media()->delete();
        $media = $this->catalogueImage($sku . '-front.jpg', $name, 'products', $adminId, 800, 1000, [255, 248, 243]);
        $hover = $this->catalogueImage($sku . '-hover.jpg', $name . ' detail', 'products', $adminId, 800, 1000, [255, 248, 243]);
        if ($media) {
            $product->media()->create(['media_id' => $media->id, 'kind' => 'image', 'is_primary' => true, 'sort_order' => 0]);
        }
        if ($hover) {
            $product->media()->create(['media_id' => $hover->id, 'kind' => 'image', 'is_primary' => false, 'sort_order' => 1]);
        }

        $mapping = SupplierProduct::updateOrCreate(
            ['vendor_id' => $vendor->id, 'product_id' => $product->id],
            [
                'supplier_sku' => $vendor->code . '-' . $product->sku,
                'supplier_cost' => bcmul((string) $price, '0.62', 2),
                'priority' => 1,
                'is_active' => true,
                'stock_verified_at' => now(),
            ]
        );

        foreach ($variants as [$size, $colour]) {
            $variant = ProductVariant::updateOrCreate(
                ['product_id' => $product->id, 'size' => $size, 'colour' => $colour],
                [
                    'sku' => $product->sku . '-' . Str::upper(Str::slug($size . '-' . $colour)),
                    'colour_hex' => $this->hex($colour),
                    'print_name' => $print,
                    'age_range' => in_array($audience, ['girls', 'kids'], true) ? $size : null,
                    'mrp' => $mrp,
                    'selling_price' => $price,
                    'is_active' => true,
                ]
            );
            SupplierVariantStock::updateOrCreate(
                ['supplier_product_id' => $mapping->id, 'product_variant_id' => $variant->id],
                ['quantity' => 18, 'reserved_quantity' => 0]
            );
        }

        $keep = collect($variants)->map(fn ($pair) => $pair[0] . '|' . $pair[1]);
        $product->variants()->get()->each(function (ProductVariant $variant) use ($keep) {
            $key = $variant->size . '|' . $variant->colour;
            if (! $keep->contains($key)) {
                $variant->update(['is_active' => false]);
            }
        });
    }

    private function setting(string $group, string $key, string $label, string $value, bool $public = true): void
    {
        SiteSetting::updateOrCreate(
            ['setting_group' => $group, 'setting_key' => $key],
            [
                'setting_label' => $label,
                'setting_type' => 'text',
                'setting_value' => $value,
                'is_public' => $public,
                'is_active' => true,
            ]
        );
    }

    private function catalogueImage(string $filename, string $label, string $collection, int $userId, int $width, int $height, array $accent): ?MediaAsset
    {
        $path = resource_path('catalogue/' . $filename);
        if (is_file($path)) {
            $binary = file_get_contents($path);
            $objectKey = $collection . '/' . Str::uuid() . '.jpg';
            Storage::disk('s3')->put($objectKey, $binary, ['ContentType' => 'image/jpeg']);

            return MediaAsset::create([
                'disk' => 's3',
                'bucket' => config('filesystems.disks.s3.bucket'),
                'object_key' => $objectKey,
                'original_name' => $filename,
                'mime_type' => 'image/jpeg',
                'size_bytes' => strlen($binary),
                'visibility' => 'public',
                'collection' => $collection,
                'uploaded_by' => $userId,
            ]);
        }

        if (! function_exists('imagecreatetruecolor')) {
            return null;
        }

        $image = imagecreatetruecolor($width, $height);
        $ivory = imagecolorallocate($image, 255, 248, 243);
        $plum = imagecolorallocate($image, 113, 59, 89);
        $charcoal = imagecolorallocate($image, 41, 37, 42);
        $blush = imagecolorallocate($image, 235, 217, 226);
        $accentColor = imagecolorallocate($image, $accent[0], $accent[1], $accent[2]);
        imagefilledrectangle($image, 0, 0, $width, $height, $ivory);
        imagefilledrectangle($image, 0, 0, $width, 18, $accentColor);
        imagefilledrectangle($image, (int) ($width * 0.18), (int) ($height * 0.18), (int) ($width * 0.82), (int) ($height * 0.68), $blush);
        $font = $this->fontPath();
        if ($font) {
            imagettftext($image, 28, 0, 48, (int) ($height * 0.80), $charcoal, $font, substr($label, 0, 32));
            imagettftext($image, 16, 0, 48, (int) ($height * 0.80) + 36, $plum, $font, 'AutoWave Clothes');
            imagettftext($image, 14, 0, 48, (int) ($height * 0.80) + 64, $charcoal, $font, 'Catalogue photograph pending');
        } else {
            imagestring($image, 5, 48, (int) ($height * 0.78), substr($label, 0, 32), $charcoal);
            imagestring($image, 3, 48, (int) ($height * 0.78) + 22, 'AutoWave Clothes', $plum);
            imagestring($image, 2, 48, (int) ($height * 0.78) + 42, 'Catalogue photograph pending', $charcoal);
        }

        ob_start();
        imagejpeg($image, null, 88);
        $binary = ob_get_clean();
        imagedestroy($image);

        $objectKey = $collection . '/' . Str::uuid() . '.jpg';
        Storage::disk('s3')->put($objectKey, $binary, ['ContentType' => 'image/jpeg']);

        return MediaAsset::create([
            'disk' => 's3',
            'bucket' => config('filesystems.disks.s3.bucket'),
            'object_key' => $objectKey,
            'original_name' => Str::slug($label) . '.jpg',
            'mime_type' => 'image/jpeg',
            'size_bytes' => strlen($binary),
            'visibility' => 'public',
            'collection' => $collection,
            'uploaded_by' => $userId,
        ]);
    }

    private function fontPath(): ?string
    {
        foreach ([
            'C:\\Windows\\Fonts\\segoeui.ttf',
            'C:\\Windows\\Fonts\\arial.ttf',
            '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        ] as $path) {
            if (is_file($path)) {
                return $path;
            }
        }

        return null;
    }

    private function hex(string $colour): string
    {
        return match (strtolower($colour)) {
            'ivory' => '#FFF8F3',
            'blush' => '#EBD9E2',
            'sage' => '#A8B8A0',
            'plum' => '#713B59',
            'coral' => '#E88F91',
            'blue' => '#5C8EC4',
            'pink' => '#ECA8B8',
            'maroon' => '#842E44',
            'teal' => '#589CA8',
            'purple' => '#9C76BA',
            'yellow' => '#F4D65C',
            'green' => '#5C9670',
            default => '#E9E1DD',
        };
    }
}
