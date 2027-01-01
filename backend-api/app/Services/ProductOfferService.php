<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductVendorOffer;
use App\Models\SupplierProduct;
use App\Models\Vendor;

class ProductOfferService
{
    public function __construct(private NotificationService $notifications) {}

    /** Published products are offered to every active vendor who does not already supply them. */
    public function offerProduct(Product $product): void
    {
        if ($product->status !== 'published') {
            return;
        }
        $product->loadMissing('variants');
        Vendor::query()->where('status', 'active')->orderBy('id')->each(function (Vendor $vendor) use ($product) {
            $this->offerToVendor($product, $vendor);
        });
    }

    public function offerPublishedToVendor(Vendor $vendor): void
    {
        if ($vendor->status !== 'active') {
            return;
        }
        Product::query()->where('status', 'published')->orderBy('id')->each(function (Product $product) use ($vendor) {
            $this->offerToVendor($product, $vendor, false);
        });
    }

    public function offerToVendor(Product $product, Vendor $vendor, bool $notify = true): ?ProductVendorOffer
    {
        if ($product->status !== 'published' || $vendor->status !== 'active') {
            return null;
        }
        if (SupplierProduct::where('product_id', $product->id)->where('vendor_id', $vendor->id)->exists()) {
            return null;
        }
        $offer = ProductVendorOffer::firstOrCreate(
            ['product_id' => $product->id, 'vendor_id' => $vendor->id],
            ['status' => 'offered'],
        );
        if ($notify && $offer->wasRecentlyCreated) {
            $this->notifications->notifyVendorUsers($vendor->id, 'Product available to supply', $product->name . ' is available. Accept it if you can supply this product.', [
                'product_offer_id' => $offer->id,
            ]);
        }

        return $offer;
    }

    public function markSelected(int $productId, int $vendorId): void
    {
        ProductVendorOffer::where('product_id', $productId)->where('vendor_id', $vendorId)->update([
            'status' => 'selected',
            'selected_at' => now(),
        ]);
    }
}
