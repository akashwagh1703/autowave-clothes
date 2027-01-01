<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\ProductVariant;
use App\Models\User;
use App\Support\Money;
use App\Support\PricePolicy;
use Illuminate\Validation\ValidationException;

class CartService
{
    public function resolve(?User $user, ?string $guestToken): Cart
    {
        if ($user) {
            return Cart::firstOrCreate(['user_id' => $user->id]);
        }

        if (! $guestToken) {
            $guestToken = bin2hex(random_bytes(16));
        }

        return Cart::firstOrCreate(['guest_token' => $guestToken]);
    }

    public function add(Cart $cart, int $variantId, int $quantity): Cart
    {
        $variant = ProductVariant::with('product')->findOrFail($variantId);

        if (! $this->isPurchasable($variant)) {
            throw ValidationException::withMessages(['product_variant_id' => 'This item is not available.']);
        }

        $available = $variant->availableQuantity();
        $existing = $cart->items()->where('product_variant_id', $variantId)->first();
        $nextQty = ($existing?->quantity ?? 0) + $quantity;

        if ($nextQty > $available) {
            throw ValidationException::withMessages(['quantity' => 'Requested quantity is not available.']);
        }

        CartItem::updateOrCreate(
            ['cart_id' => $cart->id, 'product_variant_id' => $variantId],
            ['quantity' => $nextQty]
        );

        return $cart->fresh('items.variant.product.media.media');
    }

    public function present(Cart $cart): array
    {
        $cart->load(['items.variant.product.media.media']);
        $items = [];
        $subtotal = '0.00';

        foreach ($cart->items as $item) {
            $variant = $item->variant;
            $product = $variant->product;
            $line = Money::mul($variant->selling_price, $item->quantity);
            $primary = $product->media->firstWhere('is_primary', true) ?? $product->media->first();

            $purchasable = $this->isPurchasable($variant);
            if ($purchasable) {
                $subtotal = Money::add($subtotal, $line);
            }

            $items[] = [
                'id' => $item->id,
                'quantity' => $item->quantity,
                'variant_id' => $variant->id,
                'size' => $variant->size,
                'colour' => $variant->colour,
                'sku' => $variant->sku,
                'unit_price' => $variant->selling_price,
                'mrp' => $variant->mrp,
                'line_total' => number_format($line, 2, '.', ''),
                'available' => $variant->availableQuantity(),
                'purchasable' => $purchasable,
                'product' => [
                    'id' => $product->id,
                    'name' => $product->name,
                    'slug' => $product->slug,
                    'image' => $primary?->media?->url(),
                ],
            ];
        }

        return [
            'id' => $cart->id,
            'guest_token' => $cart->guest_token,
            'items' => $items,
            'subtotal' => number_format($subtotal, 2, '.', ''),
            'item_count' => $cart->items->sum('quantity'),
            'has_unavailable_items' => collect($items)->contains(fn ($item) => ! $item['purchasable']),
        ];
    }

    public function isPurchasable(?ProductVariant $variant): bool
    {
        if (! $variant || ! $variant->is_active || ! $variant->product) {
            return false;
        }

        return $variant->product->status === 'published' && PricePolicy::isSellable($variant->selling_price);
    }
}
