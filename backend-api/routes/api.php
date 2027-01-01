<?php

use App\Http\Controllers\Api\Admin\AuthSettingsController;
use App\Http\Controllers\Api\Admin\CatalogueController;
use App\Http\Controllers\Api\Admin\InsightController;
use App\Http\Controllers\Api\Admin\OrderController;
use App\Http\Controllers\Api\Admin\PartnerController;
use App\Http\Controllers\Api\Admin\PaymentSettingsController;
use App\Http\Controllers\Api\Admin\SystemController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\ConversationController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\StorefrontController;
use App\Http\Controllers\Api\VendorCatalogueController;
use App\Http\Controllers\Api\VendorController;
use App\Http\Controllers\Api\VendorOfferController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', [HealthController::class, 'show']);

    Route::post('/auth/customer/firebase', [AuthController::class, 'firebaseLogin'])->middleware('throttle:20,1');
    Route::post('/auth/admin/login', [AuthController::class, 'adminLogin'])->middleware('throttle:10,1');
    Route::post('/auth/vendor/login', [AuthController::class, 'vendorLogin'])->middleware('throttle:10,1');

    Route::get('/storefront/auth', [StorefrontController::class, 'auth']);
    Route::get('/storefront/settings', [StorefrontController::class, 'settings']);
    Route::get('/storefront/offers', [StorefrontController::class, 'offers']);
    Route::get('/storefront/home', [StorefrontController::class, 'home']);
    Route::get('/storefront/categories', [StorefrontController::class, 'categories']);
    Route::get('/storefront/products', [StorefrontController::class, 'products']);
    Route::get('/storefront/products/{slug}', [StorefrontController::class, 'product']);
    Route::get('/storefront/filters', [StorefrontController::class, 'filters']);
    Route::get('/storefront/suggestions', [StorefrontController::class, 'suggestions']);
    Route::get('/storefront/delivery-estimate', [StorefrontController::class, 'deliveryEstimate']);
    Route::get('/storefront/pincode/{pincode}', [StorefrontController::class, 'pincodeLookup'])->middleware('throttle:30,1');
    Route::get('/storefront/seo', [StorefrontController::class, 'seo']);
    Route::post('/storefront/newsletter', [StorefrontController::class, 'newsletter'])->middleware('throttle:10,1');

    Route::get('/cart', [CartController::class, 'show']);
    Route::post('/cart/items', [CartController::class, 'add']);
    Route::patch('/cart/items/{item}', [CartController::class, 'update']);
    Route::delete('/cart/items/{item}', [CartController::class, 'destroy']);
    Route::post('/checkout/quote', [CheckoutController::class, 'quote']);
    Route::post('/payments/webhook', [CheckoutController::class, 'webhook']);
    Route::post('/payments/webhook/razorpay', [CheckoutController::class, 'webhook']);
    Route::post('/payments/webhook/phonepe', [CheckoutController::class, 'phonepeWebhook']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::post('/auth/customer/firebase/mobile', [AuthController::class, 'firebaseMobile'])->middleware(['user.type:customer', 'throttle:10,1']);
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);

        Route::middleware('user.type:customer')->group(function () {
            Route::get('/wishlist', [CartController::class, 'wishlist']);
            Route::post('/wishlist/toggle', [CartController::class, 'toggleWishlist']);
            Route::get('/addresses', [CheckoutController::class, 'addresses']);
            Route::post('/addresses', [CheckoutController::class, 'storeAddress']);
            Route::put('/addresses/{address}', [CheckoutController::class, 'updateAddress']);
            Route::post('/addresses/{address}/default', [CheckoutController::class, 'defaultAddress']);
            Route::delete('/addresses/{address}', [CheckoutController::class, 'destroyAddress']);
            Route::put('/account/profile', [AuthController::class, 'updateCustomerProfile']);
            Route::post('/checkout/place', [CheckoutController::class, 'place']);
            Route::post('/orders/{order}/pay/verify', [CheckoutController::class, 'verifyPayment']);
            Route::post('/orders/{order}/pay/retry', [CheckoutController::class, 'retryPayment']);
            Route::get('/orders/{order}/payment-status', [CheckoutController::class, 'paymentStatus']);
            Route::get('/orders/{order}/invoice', [CheckoutController::class, 'invoice']);
            Route::get('/orders', [CheckoutController::class, 'orders']);
            Route::get('/order-items', [CheckoutController::class, 'orderItems']);
            Route::get('/orders/{order}', [CheckoutController::class, 'order']);
            Route::post('/orders/{order}/returns', [CheckoutController::class, 'requestReturn']);
            Route::get('/support', [ConversationController::class, 'customerIndex']);
            Route::post('/support', [ConversationController::class, 'customerStore'])->middleware('throttle:20,1');
            Route::get('/support/{id}', [ConversationController::class, 'customerShow']);
            Route::post('/support/{id}/messages', [ConversationController::class, 'customerReply'])->middleware('throttle:20,1');
            Route::post('/products/{product}/reviews', [CheckoutController::class, 'storeReview']);
        });

        Route::put('/auth/password', [AuthController::class, 'changePassword'])->middleware(['user.type:admin,vendor', 'throttle:10,1']);

        Route::middleware('user.type:admin')->prefix('admin')->group(function () {
            // Shared by every admin screen; returns names and counts only.
            Route::get('/counters', [InsightController::class, 'counters']);
            Route::get('/lookups', [InsightController::class, 'lookups']);
            Route::get('/lookups/products', [InsightController::class, 'productLookup']);
            Route::post('/media', [SystemController::class, 'uploadMedia']);

            Route::get('/dashboard', [InsightController::class, 'dashboard'])->middleware('permission:dashboard.view');

            Route::middleware('permission:reports.view')->group(function () {
                Route::get('/reports', [InsightController::class, 'reports']);
                Route::get('/reports/export/{type}', [InsightController::class, 'exportReport']);
            });

            Route::middleware('permission:catalogue.manage')->group(function () {
                Route::get('/categories', [CatalogueController::class, 'categories']);
                Route::post('/categories', [CatalogueController::class, 'storeCategory']);
                Route::put('/categories/{category}', [CatalogueController::class, 'updateCategory']);
                Route::delete('/categories/{category}', [CatalogueController::class, 'deleteCategory']);
                Route::get('/products', [CatalogueController::class, 'products']);
                Route::post('/products', [CatalogueController::class, 'storeProduct']);
                Route::post('/products/bulk', [CatalogueController::class, 'bulkProducts']);
                Route::get('/products/import-template', [CatalogueController::class, 'importTemplate']);
                Route::post('/products/import', [CatalogueController::class, 'importProducts']);
                Route::get('/products/{product}', [CatalogueController::class, 'product']);
                Route::put('/products/{product}', [CatalogueController::class, 'updateProduct']);
                Route::post('/products/{product}/reject', [CatalogueController::class, 'rejectProduct']);
                Route::post('/products/{product}/offers/{offer}/select', [CatalogueController::class, 'selectVendorOffer']);
                Route::post('/products/{product}/media', [CatalogueController::class, 'attachMedia']);
                Route::put('/products/{product}/media/{mediaId}/primary', [CatalogueController::class, 'primaryMedia']);
                Route::delete('/products/{product}/media/{mediaId}', [CatalogueController::class, 'deleteMedia']);
                Route::get('/coupons', [CatalogueController::class, 'coupons']);
                Route::post('/coupons', [CatalogueController::class, 'storeCoupon']);
                Route::put('/coupons/{coupon}', [CatalogueController::class, 'updateCoupon']);
                Route::delete('/coupons/{coupon}', [CatalogueController::class, 'deleteCoupon']);
                Route::get('/reviews', [CatalogueController::class, 'reviews']);
                Route::put('/reviews/{review}', [CatalogueController::class, 'updateReview']);
            });

            Route::middleware('permission:orders.manage')->group(function () {
                Route::get('/orders', [OrderController::class, 'index']);
                Route::get('/orders/export', [OrderController::class, 'export']);
                Route::get('/orders/{order}', [OrderController::class, 'show']);
                Route::post('/orders/{order}/cancel', [OrderController::class, 'cancel']);
                Route::post('/orders/{order}/refund', [OrderController::class, 'refund']);
                Route::post('/orders/{order}/collect-cod', [OrderController::class, 'collectCod']);
                Route::get('/orders/{order}/invoice', [OrderController::class, 'invoice']);
                Route::post('/orders/{order}/assign', [OrderController::class, 'assign']);
                Route::post('/supplier-orders/{id}/approve', [OrderController::class, 'approve']);
                Route::post('/supplier-orders/{id}/withdraw', [OrderController::class, 'withdraw']);
                Route::post('/supplier-orders/{id}/confirm-dispatch', [OrderController::class, 'confirmDispatch']);
                Route::post('/supplier-orders/{id}/deliver', [OrderController::class, 'deliver']);
                Route::post('/supplier-orders/{id}/reassign', [OrderController::class, 'reassign']);
                Route::get('/messages', [ConversationController::class, 'adminIndex']);
                Route::post('/messages', [ConversationController::class, 'adminStore']);
                Route::get('/messages/{id}', [ConversationController::class, 'adminShow']);
                Route::post('/messages/{id}/messages', [ConversationController::class, 'adminReply']);
                Route::post('/messages/{id}/close', [ConversationController::class, 'adminClose']);
                Route::get('/returns', [OrderController::class, 'returns']);
                Route::get('/returns/{returnRequest}', [OrderController::class, 'showReturn']);
                Route::put('/returns/{returnRequest}', [OrderController::class, 'updateReturn']);
                Route::get('/customers', [OrderController::class, 'customers']);
                Route::get('/customers/{id}', [OrderController::class, 'customer']);
                Route::put('/customers/{id}', [OrderController::class, 'updateCustomer']);
            });

            Route::middleware('permission:vendors.manage')->group(function () {
                Route::get('/vendors', [PartnerController::class, 'vendors']);
                Route::post('/vendors', [PartnerController::class, 'storeVendor']);
                Route::get('/vendors/{vendor}', [PartnerController::class, 'vendor']);
                Route::put('/vendors/{vendor}', [PartnerController::class, 'updateVendor']);
                Route::put('/vendors/{vendor}/status', [PartnerController::class, 'vendorStatus']);
                Route::post('/vendors/{vendor}/logo', [PartnerController::class, 'uploadLogo']);
                Route::get('/supplier-products', [PartnerController::class, 'supplierProducts']);
                Route::post('/supplier-products', [PartnerController::class, 'mapSupplierProduct']);
                Route::put('/supplier-products/{supplierProduct}', [PartnerController::class, 'updateSupplierProduct']);
                Route::get('/settlements', [PartnerController::class, 'settlements']);
                Route::post('/settlements', [PartnerController::class, 'createSettlement']);
                Route::get('/settlements/preview', [PartnerController::class, 'previewSettlement']);
                Route::get('/settlements/{settlement}', [PartnerController::class, 'settlement']);
                Route::put('/settlements/{settlement}', [PartnerController::class, 'updateSettlement']);
            });

            Route::middleware('permission:settings.manage')->group(function () {
                Route::get('/settings', [SystemController::class, 'settings']);
                Route::put('/settings', [SystemController::class, 'updateSettings']);
                Route::get('/payments', [PaymentSettingsController::class, 'show']);
                Route::put('/payments', [PaymentSettingsController::class, 'update']);
                Route::get('/login-settings', [AuthSettingsController::class, 'show']);
                Route::put('/login-settings', [AuthSettingsController::class, 'update']);
                Route::get('/seo', [SystemController::class, 'seo']);
                Route::post('/seo', [SystemController::class, 'storeSeo']);
                Route::put('/seo/{seo}', [SystemController::class, 'updateSeo']);
                Route::delete('/seo/{seo}', [SystemController::class, 'deleteSeo']);
            });

            Route::middleware('permission:users.manage')->group(function () {
                Route::get('/users', [SystemController::class, 'users']);
                Route::post('/users', [SystemController::class, 'storeUser']);
                Route::put('/users/{id}', [SystemController::class, 'updateUser']);
                Route::get('/roles', [SystemController::class, 'roles']);
                Route::post('/roles', [SystemController::class, 'storeRole']);
                Route::put('/roles/{role}', [SystemController::class, 'updateRole']);
                Route::delete('/roles/{role}', [SystemController::class, 'deleteRole']);
                Route::get('/activity-logs', [InsightController::class, 'logs']);
            });
        });

        Route::middleware('user.type:vendor')->prefix('vendor')->group(function () {
            Route::get('/profile', [VendorController::class, 'profile']);
            Route::get('/agreement', [VendorController::class, 'agreement']);
            Route::post('/agreement/accept', [VendorController::class, 'acceptAgreement']);
            Route::get('/counters', [VendorController::class, 'counters']);
            Route::middleware('vendor.agreement')->group(function () {
                Route::get('/dashboard', [VendorController::class, 'dashboard']);
                Route::get('/orders', [VendorController::class, 'orders']);
                Route::get('/orders/{id}', [VendorController::class, 'order']);
                Route::post('/orders/{id}/accept', [VendorController::class, 'accept']);
                Route::post('/orders/{id}/reject', [VendorController::class, 'reject']);
                Route::post('/orders/{id}/packing', [VendorController::class, 'packing']);
                Route::post('/orders/{id}/ready', [VendorController::class, 'ready']);
                Route::post('/orders/{id}/dispatch', [VendorController::class, 'dispatch']);
                Route::get('/messages', [ConversationController::class, 'vendorIndex']);
                Route::post('/messages', [ConversationController::class, 'vendorStore'])->middleware('throttle:20,1');
                Route::get('/messages/{id}', [ConversationController::class, 'vendorShow']);
                Route::post('/messages/{id}/messages', [ConversationController::class, 'vendorReply'])->middleware('throttle:20,1');
                Route::get('/products', [VendorController::class, 'products']);
                Route::put('/stock', [VendorController::class, 'updateStocks']);
                Route::get('/offers', [VendorOfferController::class, 'index']);
                Route::get('/offers/{id}', [VendorOfferController::class, 'show']);
                Route::post('/offers/{id}/accept', [VendorOfferController::class, 'accept']);
                Route::post('/offers/{id}/decline', [VendorOfferController::class, 'decline']);
                Route::get('/lookups', [VendorCatalogueController::class, 'lookups']);
                Route::get('/submissions', [VendorCatalogueController::class, 'index']);
                Route::post('/submissions', [VendorCatalogueController::class, 'store']);
                Route::get('/submissions/{product}', [VendorCatalogueController::class, 'show']);
                Route::put('/submissions/{product}', [VendorCatalogueController::class, 'update']);
                Route::post('/submissions/{product}/resubmit', [VendorCatalogueController::class, 'resubmit']);
                Route::post('/submissions/{product}/media', [VendorCatalogueController::class, 'attachMedia']);
                Route::put('/submissions/{product}/media/{mediaId}/primary', [VendorCatalogueController::class, 'primaryMedia']);
                Route::delete('/submissions/{product}/media/{mediaId}', [VendorCatalogueController::class, 'deleteMedia']);
                Route::get('/settlements', [VendorController::class, 'settlements']);
                Route::get('/settlements/{id}', [VendorController::class, 'settlement']);
            });
        });
    });
});
