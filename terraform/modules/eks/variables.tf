// The environment supplies cluster, node, network, and controller settings.
variable "project_name" {
  description = "Name of the project goes here"
  type        = string
}

variable "aws_region" {
  description = "AWS Region"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID"
  type        = string
}


variable "environment" {
  description = "Environment of the project"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment can only be: dev, prod or staging"
  }
}


variable "cluster_config" {
  description = "EKS Cluster configuration"
  type = object({
    subnet_ids      = list(string)
    cluster_name    = string
    cluster_version = string
    cluster_endpoint_config = object({
      endpoint_private_access = bool
      endpoint_public_access  = bool
    })
    enable_cluster_logging_types = list(string)
  })
}

variable "kms_key_arn" {
  description = "KMS Key ARN"
  type        = string
}

variable "node_config" {
  description = "Node group configuration"
  type = object({
    private_subnet_ids = list(string)
    node_instance_type = list(string)
    capacity_type      = list(string)
    node_min_size      = number
    node_max_size      = number
    node_desired_size  = number

    disk_size   = number
    node_labels = map(string)
  })
}

variable "addons_config" {
  description = "EKS Addon configuration"
  type = map(object({
    addon_name                  = string
    addon_version               = string
    resolve_conflicts_on_create = string
    resolve_conflicts_on_update = string
  }))
}

variable "alb_controller" {
  description = ""
  type = object({
    name          = optional(string, "aws-alb-controller")
    chart_version = optional(string, "")
    enabled       = optional(bool, true)
  })

}

variable "rds_kms_key_arn" {
  type = string
}

variable "metadata" {
  description = "Metadata for the AWS resources"
  type = object({
    owner      = string
    repository = string
  })
}

variable "secrets_manager_arn" {
  description = "Secrets Manager ARN"
  type        = string
}

variable "ecr_kms_key_arn" { type = string }

variable "github_user" {
  type    = string
  default = "harishazmohd"
}

variable "github_repo" {
  type    = string
  default = "Eks-platform"
}

variable "frontend_ecr_arn" {
  type = string
}

variable "backend_ecr_arn" {
  type = string
}

variable "karpenter_version" {
  description = "Pinned Karpenter Helm chart version."
  type        = string
  default     = "1.14.1"
}

variable "common_tags" {
  description = "Additional tags applied to all resources."
  type        = map(string)
  default     = {}
}

variable "argocd_config" {
  description = "Shared ArgoCD repository, namespace, and cluster server settings."
  type = object({
    namespace       = optional(string, "argocd")
    repo_url        = optional(string, "https://github.com/harishazmohd/Eks-platform.git")
    target_revision = optional(string, "main")
    server          = optional(string, "https://kubernetes.default.svc")
  })
  default = {}
}

variable "argocd_projects" {
  description = "ArgoCD AppProject definitions keyed by project key."
  type = map(object({
    name         = string
    description  = string
    source_repos = list(string)
    destinations = list(object({
      namespace = string
      server    = string
    }))
    namespace_resource_whitelist = list(object({
      group = string
      kind  = string
    }))
    cluster_resource_whitelist = list(object({
      group = string
      kind  = string
    }))
  }))
  default = {}
}

variable "argocd_applications" {
  description = "ArgoCD Application definitions keyed by application key."
  type = map(object({
    name             = string
    project          = string
    path             = string
    value_files      = optional(list(string), [])
    namespace        = optional(string, "")
    create_namespace = optional(bool, false)
    prune            = optional(bool, true)
    self_heal        = optional(bool, true)
    repo_url         = optional(string)
    target_revision  = optional(string)
    server           = optional(string)
  }))
  default = {}
}
