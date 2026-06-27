// src-tauri/src/di.rs
// A-1: Dependency Injection container — service registry for typed shared services.
// Provides a centralized way to register and resolve service dependencies.
use std::any::{Any, TypeId};
use std::collections::HashMap;
use std::sync::Mutex;

/// Thread-safe service container.
pub struct ServiceContainer {
    services: Mutex<HashMap<TypeId, Box<dyn Any + Send + Sync>>>,
}

impl ServiceContainer {
    pub fn new() -> Self {
        Self { services: Mutex::new(HashMap::new()) }
    }

    /// Register a service instance by its type.
    pub fn register<T: Send + Sync + 'static>(&self, service: T) {
        let mut map = self.services.lock().unwrap();
        map.insert(TypeId::of::<T>(), Box::new(service));
    }

    /// Resolve a service by its type. Returns None if not registered.
    pub fn resolve<T: Send + Sync + 'static>(&self) -> Option<tokio::sync::OwnedRwLock<T>> {
        let map = self.services.lock().unwrap();
        map.get(&TypeId::of::<T>())
            .and_then(|b| b.downcast_ref::<T>().cloned())
            .map(|v| tokio::sync::OwnedRwLock::new_owned(Box::new(v)))
            .ok()
    }

    /// Check if a service of type T is registered.
    pub fn is_registered<T: 'static>(&self) -> bool {
        let map = self.services.lock().unwrap();
        map.contains_key(&TypeId::of::<T>())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    trait TestService: Send + Sync {
        fn value(&self) -> i32;
    }
    impl TestService for i32 {
        fn value(&self) -> i32 { *self }
    }

    #[test]
    fn test_register_and_check() {
        let container = ServiceContainer::new();
        container.register(42i32);
        assert!(container.is_registered::<i32>());
    }

    #[test]
    fn test_not_registered_returns_false() {
        let container = ServiceContainer::new();
        assert!(!container.is_registered::<String>());
    }
}
