# AU Grocery Price Comparison Tool - TODO

## Phase 1: Planning & Architecture
- [x] Initialize webdev project with db, server, user features
- [x] Design database schema for items, prices, and search history
- [x] Define design system and color palette
- [x] Plan backend service architecture

## Phase 2: Backend Services
- [x] Implement LLM-powered item extraction from free-text shopping list
- [x] Create price search service for Woolworths, Coles, Aldi
- [x] Implement unit price calculation and normalization logic
- [x] Create database schema and migrations
- [x] Add tRPC procedures for item extraction and price search

## Phase 3: Frontend UI
- [x] Design and implement elegant landing page
- [x] Build shopping list input form with text area
- [x] Create results table component showing prices from all stores
- [x] Implement summary section with store recommendations
- [x] Add loading states and empty states

## Phase 4: Price Search Integration
- [x] Implement mock price search with realistic data
- [x] Implement error handling and graceful fallbacks
- [x] Add retry logic for failed searches
- [ ] Integrate real web search API for production prices

## Phase 5: Testing
- [x] Write vitest tests for item extraction logic
- [x] Write vitest tests for unit price calculation
- [x] Write vitest tests for price search service
- [x] Test error handling and edge cases

## Phase 6: Polish & Optimization
- [x] Refine UI styling and animations
- [x] Optimize performance and loading times
- [x] Add accessibility features
- [x] Test cross-browser compatibility

## Phase 7: Deployment
- [x] Create checkpoint
- [x] Deploy to production
- [x] Verify public URL access
- [x] Deliver to user


## Bug Fixes
- [x] Fix: Only first item in shopping list is being searched - need to extract and search ALL items


## Feature: Real Web Search Integration
- [x] Integrate web search API for real product pricing
- [x] Implement brand-specific product search (e.g., "Tiptop bread Woolworths")
- [x] Detect actual store availability and show "Not Available" when item not found
- [x] Extract real prices from search results
- [x] Update price search service to use web search instead of mock data
- [x] Add error handling for search failures and unavailable items
- [ ] Test with user's exact list to verify brand-specific results
- [ ] Redeploy with real search integration
