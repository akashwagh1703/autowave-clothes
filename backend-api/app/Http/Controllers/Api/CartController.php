<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CartItem;
use App\Models\Wishlist;
use App\Services\CartService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class CartController extends Controller
{
    public function show(Request $request, CartService $carts)
    {
        $cart = $carts->resolve($request->user('sanctum'), $request->header('X-Guest-Token'));

        return ApiResponse::success($carts->present($cart));
    }

    public function add(Request $request, CartService $carts)
    {
        $data = $request->validate([
            'product_variant_id' => ['required', 'exists:product_variants,id'],
            'quantity' => ['required', 'integer', 'min:1'],
        ]);
        $cart = $carts->resolve($request->user('sanctum'), $request->header('X-Guest-Token'));
        $carts->add($cart, (int) $data['product_variant_id'], (int) $data['quantity']);

        return ApiResponse::success($carts->present($cart->fresh()), 'Item added to cart');
    }

    public function update(Request $request, CartItem $item, CartService $carts)
    {
        $cart = $carts->resolve($request->user('sanctum'), $request->header('X-Guest-Token'));
        abort_unless($item->cart_id === $cart->id, 404);
        $data = $request->validate(['quantity' => ['required', 'integer', 'min:1']]);
        if (! $carts->isPurchasable($item->variant()->with('product')->first())) {
            return ApiResponse::error('This item is no longer available. Remove it from your cart.', 422);
        }
        if ($data['quantity'] > $item->variant->availableQuantity()) {
            return ApiResponse::error('Requested quantity is not available.', 422);
        }
        $item->update(['quantity' => $data['quantity']]);

        return ApiResponse::success($carts->present($cart->fresh()), 'Cart updated');
    }

    public function destroy(Request $request, CartItem $item, CartService $carts)
    {
        $cart = $carts->resolve($request->user('sanctum'), $request->header('X-Guest-Token'));
        abort_unless($item->cart_id === $cart->id, 404);
        $item->delete();

        return ApiResponse::success($carts->present($cart->fresh()), 'Item removed');
    }

    public function wishlist(Request $request)
    {
        $wishlist = Wishlist::firstOrCreate(['user_id' => $request->user()->id]);
        $wishlist->load('items.product.media.media');

        return ApiResponse::success($wishlist->items->map(fn ($item) => [
            'id' => $item->id,
            'product' => [
                'id' => $item->product->id,
                'name' => $item->product->name,
                'slug' => $item->product->slug,
                'selling_price' => $item->product->selling_price,
                'mrp' => $item->product->mrp,
                'image' => ($item->product->media->firstWhere('is_primary', true) ?? $item->product->media->first())?->media?->url(),
                'hover_image' => $item->product->media->first(fn ($media) => ! $media->is_primary)?->media?->url(),
            ],
        ]));
    }

    public function toggleWishlist(Request $request)
    {
        $data = $request->validate(['product_id' => ['required', 'exists:products,id']]);
        $wishlist = Wishlist::firstOrCreate(['user_id' => $request->user()->id]);
        $existing = $wishlist->items()->where('product_id', $data['product_id'])->first();
        if ($existing) {
            $existing->delete();
            return ApiResponse::success(['wishlisted' => false], 'Removed from wishlist');
        }
        $wishlist->items()->create(['product_id' => $data['product_id']]);

        return ApiResponse::success(['wishlisted' => true], 'Added to wishlist');
    }
}
