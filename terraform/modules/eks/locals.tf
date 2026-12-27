// Centralize names, role definitions, OIDC subjects, and common tags.
locals {
  name_prefix = "${var.project_name}-${var.environment}"
  names = {
    eks_cluster_role       = "${local.name_prefix}-eks-cluster-role"
    eks_cluster_name       = var.cluster_config.cluster_name
    node_group_name        = "${local.name_prefix}-node-group"
    karpenter_controller   = "${local.name_prefix}-karpenter-controller"
    karpenter_node_role    = "${local.name_prefix}-karpenter-node-role"
    karpenter_node_profile = "${local.name_prefix}-karpenter-node"
  }

  role_config = {
    cluster_role = {
      name        = "${local.name_prefix}-eks-cluster-role"
      role_policy = data.aws_iam_policy_document.eks_cluster_assume_role.json
      policy_arns = ["AmazonEKSClusterPolicy"]
    }
    node_group_role = {
      name        = "${local.name_prefix}-eks-node-group-role"
      role_policy = data.aws_iam_policy_document.node_group_assume_role.json
      policy_arns = ["AmazonEKSWorkerNodePolicy", "AmazonEC2ContainerRegistryReadOnly", "AmazonEKS_CNI_Policy"]
    }
  }

  iam_role_attachment = {
    for attachment in flatten([
      for role_key, role_config in local.role_config : [
        for policy in role_config.policy_arns : {
          key        = "${role_key}-${policy}"
          role_key   = role_key
          policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/${policy}"
        }
      ]
    ]) : attachment.key => attachment
  }

  alb_controller_subject = "system:serviceaccount:kube-system:${var.alb_controller.name}"
  oidc_host              = replace(aws_iam_openid_connect_provider.this.url, "https://", "")

  common_tags = merge(var.common_tags,
    {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "Terraform"
      Owner       = var.metadata.owner
      Repository  = var.metadata.repository
    }
  )

  policy_prefix = "arn:${data.aws_partition.current.partition}:iam::aws:policy"

  argocd_projects = {
    for key, project in var.argocd_projects : key => {
      apiVersion = "argoproj.io/v1alpha1"
      kind       = "AppProject"
      metadata = {
        name      = project.name
        namespace = var.argocd_config.namespace
      }
      spec = {
        description                = project.description
        sourceRepos                = project.source_repos
        destinations               = project.destinations
        namespaceResourceWhitelist = project.namespace_resource_whitelist
        clusterResourceWhitelist   = project.cluster_resource_whitelist
      }
    }
  }

  argocd_applications = {
    for key, app in var.argocd_applications : key => {
      apiVersion = "argoproj.io/v1alpha1"
      kind       = "Application"
      metadata = {
        name      = app.name
        namespace = var.argocd_config.namespace
      }
      spec = {
        project = app.project
        source = merge(
          {
            repoURL        = coalesce(app.repo_url, var.argocd_config.repo_url)
            targetRevision = coalesce(app.target_revision, var.argocd_config.target_revision)
            path           = app.path
          },
          length(app.value_files) > 0 ? {
            helm = {
              valueFiles = app.value_files
            }
          } : {}
        )
        destination = {
          server    = coalesce(app.server, var.argocd_config.server)
          namespace = app.namespace
        }
        syncPolicy = merge(
          {
            automated = {
              prune    = app.prune
              selfHeal = app.self_heal
            }
          },
          app.create_namespace ? {
            syncOptions = [
              "CreateNamespace=true"
            ]
          } : {}
        )
      }
    }
  }

}
